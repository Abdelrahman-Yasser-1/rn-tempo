import { graphqlAsHttp } from './graphql.ts';
import type { CurlParse, RunnerBody, RunnerFormField, RunnerHeader, RunnerRequest } from './request.ts';

/** A cURL command that cannot be read; the message says why. */
export class CurlError extends Error {}

/** Longest command the parser takes. */
export const MAX_CURL_CHARS = 1024 * 1024;

const SHELL_STOPS = new Set(['|', ';', '&', '>', '<']);

/**
 * Splits a bash command into words: single quotes, double quotes (with `\"`, `\\`, `\$`), ANSI-C `$'…'` (what a browser's
 * "Copy as cURL" writes), backslash escapes and line continuations. It stops at an unquoted `|`, `;`, `&`, `>` or `<`
 * and says so in `rest`.
 */
export function shellWords(text: string): { words: string[]; rest?: string } {
  const words: string[] = [];
  let word = '';
  let inWord = false;
  let index = 0;
  const end = (): void => {
    if (inWord) words.push(word);
    word = '';
    inWord = false;
  };
  while (index < text.length) {
    const char = text[index] ?? '';
    if (char === '\\' && (text[index + 1] === '\n' || (text[index + 1] === '\r' && text[index + 2] === '\n'))) {
      index += text[index + 1] === '\r' ? 3 : 2;
      continue;
    }
    if (/\s/.test(char)) {
      end();
      index += 1;
      continue;
    }
    if (SHELL_STOPS.has(char)) {
      end();
      return { words, rest: text.slice(index).trim() };
    }
    inWord = true;
    if (char === '\\') {
      word += text[index + 1] ?? '';
      index += 2;
    } else if (char === "'") {
      const close = text.indexOf("'", index + 1);
      if (close < 0) throw new CurlError('A single quote is never closed.');
      word += text.slice(index + 1, close);
      index = close + 1;
    } else if (char === '$' && text[index + 1] === "'") {
      index += 2;
      for (;;) {
        if (index >= text.length) throw new CurlError("A $'…' quote is never closed.");
        const next = text[index] ?? '';
        if (next === "'") break;
        if (next !== '\\') {
          word += next;
          index += 1;
          continue;
        }
        const code = text[index + 1] ?? '';
        const simple: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', a: '\u0007', b: '\b', e: '\u001b', f: '\f', v: '\v', '0': '\0' };
        const hex = code === 'x' ? /^[0-9a-fA-F]{1,2}/.exec(text.slice(index + 2)) : code === 'u' ? /^[0-9a-fA-F]{1,4}/.exec(text.slice(index + 2)) : code === 'U' ? /^[0-9a-fA-F]{1,8}/.exec(text.slice(index + 2)) : null;
        if (hex !== null) {
          word += String.fromCodePoint(Number.parseInt(hex[0], 16));
          index += 2 + hex[0].length;
        } else {
          word += simple[code] ?? `\\${code}`;
          index += 2;
        }
      }
      index += 1;
    } else if (char === '"') {
      index += 1;
      for (;;) {
        if (index >= text.length) throw new CurlError('A double quote is never closed.');
        const next = text[index] ?? '';
        if (next === '"') break;
        if (next === '\\' && ['"', '\\', '$', '`', '\n'].includes(text[index + 1] ?? '')) {
          if (text[index + 1] !== '\n') word += text[index + 1];
          index += 2;
          continue;
        }
        word += next;
        index += 1;
      }
      index += 1;
    } else {
      word += char;
      index += 1;
    }
  }
  end();
  return { words };
}

type Handler = (value: string) => void;

/** Options that only change what curl prints, dropped without a warning. */
const QUIET = new Set(['-s', '--silent', '-S', '--show-error', '-v', '--verbose', '-i', '--include', '-#', '--progress-bar', '--compressed', '-f', '--fail', '--fail-with-body', '-N', '--no-buffer', '-g', '--globoff', '--http1.1', '--http2', '--http2-prior-knowledge', '-n', '--netrc', '--no-progress-meter']);
/** Options without a value that change how the request is sent, dropped with a warning. */
const IGNORED_FLAGS = new Set(['-L', '--location', '-k', '--insecure', '-j', '--junk-session-cookies', '-0', '--http1.0', '-4', '--ipv4', '-6', '--ipv6', '-Z', '--parallel', '--location-trusted']);
/** Options with a value that are dropped (with a warning unless they are only about output). */
const IGNORED_WITH_VALUE = new Map<string, boolean>([
  ['-o', false],
  ['--output', false],
  ['-w', false],
  ['--write-out', false],
  ['-D', false],
  ['--dump-header', false],
  ['--stderr', false],
  ['--trace', false],
  ['--trace-ascii', false],
  ['-m', true],
  ['--max-time', true],
  ['--connect-timeout', true],
  ['-x', true],
  ['--proxy', true],
  ['-U', true],
  ['--proxy-user', true],
  ['--cacert', true],
  ['--capath', true],
  ['-E', true],
  ['--cert', true],
  ['--key', true],
  ['-c', true],
  ['--cookie-jar', true],
  ['--resolve', true],
  ['--connect-to', true],
  ['--retry', true],
  ['--retry-delay', true],
  ['--retry-max-time', true],
  ['--max-redirs', true],
  ['--limit-rate', true],
  ['-r', true],
  ['--range', true],
  ['-T', true],
  ['--upload-file', true],
  ['--interface', true],
  ['--oauth2-bearer', false],
]);

const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64');

/** Reads a `curl …` command (bash quoting, as browsers and API docs write it) into a runner request. */
export function parseCurl(command: string): CurlParse {
  if (command.length > MAX_CURL_CHARS) throw new CurlError('The command is longer than 1 MB.');
  const { words, rest } = shellWords(command.trim().replace(/^\$\s+/, ''));
  const warnings: string[] = [];
  if (rest !== undefined) warnings.push(`Everything from "${rest.slice(0, 20)}" on is not part of the curl command and was left out.`);
  const [program, ...args] = words;
  if (program === undefined || !/(^|\/)curl(\.exe)?$/i.test(program)) throw new CurlError('Paste a command that starts with curl.');

  let method: string | undefined;
  let head = false;
  let get = false;
  let json = false;
  const urls: string[] = [];
  const headers: RunnerHeader[] = [];
  const data: string[] = [];
  const form: RunnerFormField[] = [];
  let bearer: string | undefined;

  const header = (line: string): void => {
    const colon = line.indexOf(':');
    if (colon <= 0) {
      // `-H "Name;"` sends an empty header; `-H Name` alone is not a header.
      if (line.endsWith(';') && line.length > 1) headers.push({ name: line.slice(0, -1).trim(), value: '' });
      else warnings.push(`-H "${line}" is not a header (Name: value) and was left out.`);
      return;
    }
    const name = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    // `-H "Name:"` removes a header curl would add; there is nothing to remove here.
    if (value === '') return;
    headers.push({ name, value });
  };
  const binaryFiles: string[] = [];
  const fromFile = (option: string, value: string): void => {
    warnings.push(`${option} ${value} reads a file, which is not followed here; the text was kept as written.`);
  };
  const withValue: Record<string, Handler> = {
    '-X': (value) => (method = value.toUpperCase()),
    '--request': (value) => (method = value.toUpperCase()),
    '-H': header,
    '--header': header,
    '-d': (value) => {
      if (value.startsWith('@')) fromFile('-d', value);
      data.push(value);
    },
    '--data-raw': (value) => data.push(value),
    '--data-binary': (value) => {
      // A lone --data-binary @file is a binary body (a file in the backend folder); anything else keeps the text.
      if (value.startsWith('@') && value.length > 1) binaryFiles.push(value.slice(1));
      data.push(value);
    },
    '--data-urlencode': (value) => {
      const at = /^([^=@]*)@/.exec(value);
      if (at !== null) {
        fromFile('--data-urlencode', value);
        data.push(value);
        return;
      }
      const equals = value.indexOf('=');
      data.push(equals < 0 ? encodeURIComponent(value) : `${value.slice(0, equals)}${equals === 0 ? '' : '='}${encodeURIComponent(value.slice(equals + 1))}`);
    },
    '--json': (value) => {
      json = true;
      if (value.startsWith('@')) fromFile('--json', value);
      data.push(value);
    },
    '-F': (value) => formField(value, false),
    '--form': (value) => formField(value, false),
    '--form-string': (value) => formField(value, true),
    '-u': (value) => {
      const colon = value.indexOf(':');
      if (colon < 0) warnings.push('-u has no password (curl would ask for one); an empty password was used.');
      headers.push({ name: 'Authorization', value: `Basic ${base64(colon < 0 ? `${value}:` : value)}` });
    },
    '-A': (value) => headers.push({ name: 'User-Agent', value }),
    '--user-agent': (value) => headers.push({ name: 'User-Agent', value }),
    '-e': (value) => headers.push({ name: 'Referer', value }),
    '--referer': (value) => headers.push({ name: 'Referer', value }),
    '-b': (value) => (value.includes('=') ? headers.push({ name: 'Cookie', value }) : warnings.push(`-b ${value} names a cookie file, which is not read here.`)),
    '--cookie': (value) => (value.includes('=') ? headers.push({ name: 'Cookie', value }) : warnings.push(`--cookie ${value} names a cookie file, which is not read here.`)),
    '--url': (value) => urls.push(value),
  };
  withValue['--user'] = withValue['-u'] as Handler;
  withValue['--data'] = withValue['-d'] as Handler;
  withValue['--data-ascii'] = withValue['-d'] as Handler;
  withValue['--oauth2-bearer'] = (value) => (bearer = value);

  function formField(value: string, literal: boolean): void {
    const equals = value.indexOf('=');
    if (equals <= 0) {
      warnings.push(`-F "${value}" is not a form field (name=value) and was left out.`);
      return;
    }
    const name = value.slice(0, equals);
    let content = value.slice(equals + 1);
    if (!literal && content.startsWith('@')) {
      content = content.slice(1).split(';')[0] ?? '';
      form.push({ name, file: content.replace(/^"|"$/g, '') });
      return;
    }
    if (!literal && content.startsWith('<')) fromFile('-F', value);
    if (!literal) content = content.split(';type=')[0] ?? content;
    form.push({ name, value: content });
  }

  const flags: Record<string, () => void> = {
    '-G': () => (get = true),
    '--get': () => (get = true),
    '-I': () => (head = true),
    '--head': () => (head = true),
  };

  const ignoreFlag = (option: string): void => {
    if (!QUIET.has(option)) warnings.push(`${option} is ignored.`);
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    const takeNext = (option: string): string => {
      const next = args[index + 1];
      if (next === undefined) throw new CurlError(`${option} needs a value.`);
      index += 1;
      return next;
    };
    if (arg.startsWith('--') && arg.length > 2) {
      const equals = arg.indexOf('=');
      const option = equals < 0 ? arg : arg.slice(0, equals);
      const inline = equals < 0 ? undefined : arg.slice(equals + 1);
      const handler = withValue[option];
      if (handler !== undefined) handler(inline ?? takeNext(option));
      else if (flags[option] !== undefined) flags[option]();
      else if (QUIET.has(option) || IGNORED_FLAGS.has(option)) ignoreFlag(option);
      else if (IGNORED_WITH_VALUE.has(option)) {
        const value = inline ?? takeNext(option);
        if (IGNORED_WITH_VALUE.get(option) === true) warnings.push(`${option} ${value} is ignored.`);
      } else warnings.push(`${option} is not known here and was left out.`);
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      // A cluster of short options (`-sSL`), where an option that takes a value takes the rest (`-XPOST`) or the next word.
      for (let at = 1; at < arg.length; at += 1) {
        const option = `-${arg[at] ?? ''}`;
        const handler = withValue[option];
        if (handler !== undefined || IGNORED_WITH_VALUE.has(option)) {
          const value = at + 1 < arg.length ? arg.slice(at + 1) : takeNext(option);
          if (handler !== undefined) handler(value);
          else if (IGNORED_WITH_VALUE.get(option) === true) warnings.push(`${option} ${value} is ignored.`);
          break;
        }
        if (flags[option] !== undefined) flags[option]();
        else if (QUIET.has(option) || IGNORED_FLAGS.has(option)) ignoreFlag(option);
        else warnings.push(`${option} is not known here and was left out.`);
      }
      continue;
    }
    urls.push(arg);
  }

  const [first, ...others] = urls;
  if (first === undefined) throw new CurlError('The command has no URL.');
  if (others.length > 0) warnings.push(`Only the first URL is used; ${others.join(', ')} was left out.`);
  let url = /^[a-z][a-z0-9+.-]*:\/\//i.test(first) || first.startsWith('{{') ? first : `http://${first}`;
  if (bearer !== undefined) headers.push({ name: 'Authorization', value: `Bearer ${bearer}` });

  const has = (name: string): boolean => headers.some((item) => item.name.toLowerCase() === name.toLowerCase());
  let body: RunnerBody | undefined;
  if (get && data.length > 0) {
    url += `${url.includes('?') ? '&' : '?'}${data.join('&')}`;
  } else if (form.length > 0) {
    if (data.length > 0) warnings.push('-d and -F were both given; curl refuses that, so the -d text was left out.');
    body = { kind: 'form', fields: form };
  } else if (data.length === 1 && binaryFiles.length === 1 && binaryFiles[0] !== undefined && binaryFiles[0] !== '-') {
    body = { kind: 'file', file: binaryFiles[0] };
    warnings.push(`The body is the file ${binaryFiles[0]}; it is sent from the backend folder, so check the path.`);
  } else if (data.length > 0) {
    for (const file of binaryFiles) fromFile('--data-binary', `@${file}`);
    const text = data.join('&');
    if (json) {
      if (!has('content-type')) headers.push({ name: 'Content-Type', value: 'application/json' });
      if (!has('accept')) headers.push({ name: 'Accept', value: 'application/json' });
    } else if (!has('content-type')) {
      headers.push({ name: 'Content-Type', value: 'application/x-www-form-urlencoded' });
    }
    const type = headers.find((item) => item.name.toLowerCase() === 'content-type')?.value ?? '';
    body = /json/i.test(type) ? { kind: 'json', text } : { kind: 'text', text };
  }
  const resolved = method ?? (head ? 'HEAD' : body !== undefined && !get ? 'POST' : 'GET');
  const request: RunnerRequest = { method: resolved, url, headers, ...(body === undefined ? {} : { body }) };
  return { request, warnings };
}

/** Quotes a word for bash with single quotes. */
export function shellQuote(word: string): string {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`;
}

/** The request as a curl command, one option per line. */
export function toCurl(given: RunnerRequest): string {
  // A GraphQL body goes out as JSON (or, for a GET, in the query string).
  const http = graphqlAsHttp(given, false);
  const request = http.ok ? http.request : given;
  const body = request.body;
  // curl sends GET, or POST once there is a body; -I is its HEAD (-X HEAD would wait for a body that never comes).
  const implied = body === undefined ? 'GET' : 'POST';
  const method = request.method === implied ? '' : request.method === 'HEAD' && body === undefined ? ' -I' : ` -X ${request.method}`;
  const parts = [`curl${method} ${shellQuote(request.url)}`];
  for (const header of request.headers) parts.push(`-H ${shellQuote(`${header.name}: ${header.value}`)}`);
  if (body?.kind === 'form') {
    for (const field of body.fields) {
      // A value that starts with @ or < (or holds ;type=) would be read as a file by -F: --form-string sends it as text.
      if ('file' in field) parts.push(`-F ${shellQuote(`${field.name}=@${field.file}`)}`);
      else parts.push(`${/^[@<]|;/.test(field.value) ? '--form-string' : '-F'} ${shellQuote(`${field.name}=${field.value}`)}`);
    }
  }
  else if (body?.kind === 'file') parts.push(`--data-binary ${shellQuote(`@${body.file}`)}`);
  else if (body !== undefined && 'text' in body) parts.push(`--data-raw ${shellQuote(body.text)}`);
  return parts.join(' \\\n  ');
}
