import type {
  RunnerBody,
  RunnerFormField,
  RunnerHeader,
  RunnerRequest,
} from '../api/admin-api.gen';

import { newId, pieces, type Row } from './model';

/**
 * The body modes the editor offers (R3, R4, R7). The engine keeps four kinds, so two modes are views of one kind:
 * URL-encoded is a `text` body with its Content-Type header, and Raw is any other `text` body. Binary is a `file` body: a
 * path inside the backend folder whose bytes the engine sends.
 */
export const BODY_MODES = [
  { id: 'none', label: 'None' },
  { id: 'json', label: 'JSON' },
  { id: 'urlencoded', label: 'URL-encoded' },
  { id: 'multipart', label: 'Multipart' },
  { id: 'raw', label: 'Raw' },
  { id: 'binary', label: 'Binary' },
  { id: 'graphql', label: 'GraphQL' },
] as const;
export type BodyMode = (typeof BODY_MODES)[number]['id'];

export const URLENCODED = 'application/x-www-form-urlencoded';

/** The content types Raw offers. The Content-Type header holds the choice, so a saved request reads the same anywhere. */
export const RAW_TYPES = [
  { type: 'text/plain', label: 'Text' },
  { type: 'application/xml', label: 'XML' },
  { type: 'text/html', label: 'HTML' },
  { type: 'text/csv', label: 'CSV' },
  { type: 'application/javascript', label: 'JavaScript' },
] as const;

const isContentType = (header: RunnerHeader) => header.name.toLowerCase() === 'content-type';

/** The request's Content-Type header value, or `''`. */
export const contentTypeHeader = (request: RunnerRequest): string =>
  request.headers.find(isContentType)?.value ?? '';

/** The headers with the Content-Type set to `type`, or taken out for `null`. Other headers keep their order. */
export function withContentType(
  headers: readonly RunnerHeader[],
  type: string | null,
): RunnerHeader[] {
  const rest = headers.filter((header) => !isContentType(header));
  return type === null ? rest : [...rest, { name: 'Content-Type', value: type }];
}

export function modeOf(request: RunnerRequest): BodyMode {
  const body = request.body;
  if (body === undefined) return 'none';
  if (body.kind === 'form') return 'multipart';
  if (body.kind === 'file') return 'binary';
  if (body.kind === 'text')
    return contentTypeHeader(request).toLowerCase().startsWith(URLENCODED) ? 'urlencoded' : 'raw';
  return body.kind;
}

/** A field as a table row; a file field keeps its path as the value and is marked by its note. */
export const FILE_NOTE = 'file';

/** The pairs a body holds, for moving them to another mode. JSON gives its top-level members, as text. */
export function pairsOf(request: RunnerRequest): RunnerFormField[] {
  const body = request.body;
  if (body === undefined) return [];
  if (body.kind === 'form') return body.fields;
  if (body.kind === 'file') return [];
  if (body.kind === 'text') return modeOf(request) === 'urlencoded' ? decodeForm(body.text) : [];
  const text = body.kind === 'json' ? body.text : (body.variables ?? '');
  const value = parseLoose(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>).map(([name, item]) => ({
    name,
    value: typeof item === 'string' ? item : JSON.stringify(item),
  }));
}

const textPairs = (pairs: readonly RunnerFormField[]) =>
  pairs.flatMap((pair) => ('value' in pair ? [pair] : []));

/** A JSON object of the pairs; numbers, booleans, null and JSON values are kept as what they are. */
function jsonOf(pairs: readonly RunnerFormField[]): string {
  const out: Record<string, unknown> = {};
  for (const pair of textPairs(pairs)) {
    const parsed = parseStrict(pair.value);
    out[pair.name] = parsed.ok && typeof parsed.value !== 'string' ? parsed.value : pair.value;
  }
  return JSON.stringify(out, null, 2);
}

/**
 * The request with its body in another mode. What can be kept is kept: JSON and Raw swap their text, and the pairs of a
 * form, a URL-encoded body or a flat JSON object move between those three modes and GraphQL variables. The
 * Content-Type header follows the mode: the engine sets it for multipart and GraphQL, and for JSON unless it names a JSON type.
 */
export function switchMode(request: RunnerRequest, mode: BodyMode): RunnerRequest {
  const current = modeOf(request);
  if (mode === current) return request;
  const rest: RunnerRequest = {
    method: request.method,
    url: request.url,
    headers: request.headers,
  };
  const pairs = pairsOf(request);
  const text =
    request.body?.kind === 'json' || request.body?.kind === 'text' ? request.body.text : '';
  const typed = (type: string | null) => withContentType(request.headers, type);
  switch (mode) {
    case 'none':
      return { ...rest, headers: current === 'urlencoded' ? typed(null) : request.headers };
    case 'json': {
      const json = pairs.length > 0 ? jsonOf(pairs) : text;
      const type = contentTypeHeader(request);
      return {
        ...rest,
        headers: typed(type.toLowerCase().includes('json') ? type : null),
        body: { kind: 'json', text: json },
      };
    }
    case 'urlencoded':
      return {
        ...rest,
        headers: typed(URLENCODED),
        body: { kind: 'text', text: encodeForm(textPairs(pairs)) },
      };
    case 'multipart':
      return { ...rest, headers: typed(null), body: { kind: 'form', fields: pairs } };
    case 'raw': {
      const type = contentTypeHeader(request);
      const keep =
        type !== '' &&
        !type.toLowerCase().startsWith(URLENCODED) &&
        !type.toLowerCase().includes('json');
      return {
        ...rest,
        headers: typed(keep ? type : 'text/plain'),
        body: { kind: 'text', text: current === 'urlencoded' ? '' : text },
      };
    }
    case 'binary':
      return { ...rest, headers: typed(null), body: { kind: 'file', file: '' } };
    case 'graphql':
      return {
        ...rest,
        headers: typed(null),
        body: { kind: 'graphql', query: '', variables: pairs.length > 0 ? jsonOf(pairs) : '' },
      };
  }
}

/** Percent-encodes text for a form body, leaving `{{variables}}` as written so the engine can fill them in. */
function encodePart(text: string): string {
  return pieces(text)
    .map((piece) =>
      piece.variable === undefined
        ? encodeURIComponent(piece.text).replace(/%20/g, '+')
        : piece.text,
    )
    .join('');
}

function decodePart(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}

/** The URL-encoded text of the pairs, in order. A pair with no value is sent as `key=`. */
export function encodeForm(pairs: readonly { name: string; value: string }[]): string {
  return pairs.map((pair) => `${encodePart(pair.name)}=${encodePart(pair.value)}`).join('&');
}

export function decodeForm(text: string): { name: string; value: string }[] {
  return text
    .split('&')
    .filter((part) => part !== '')
    .map((part) => {
      const eq = part.indexOf('=');
      return {
        name: decodePart(eq < 0 ? part : part.slice(0, eq)),
        value: eq < 0 ? '' : decodePart(part.slice(eq + 1)),
      };
    });
}

export const formRows = (pairs: readonly RunnerFormField[]): Row[] =>
  pairs.map((pair, index) => ({
    id: `f${String(index)}`,
    enabled: true,
    key: pair.name,
    value: 'value' in pair ? pair.value : pair.file,
    description: 'file' in pair ? FILE_NOTE : '',
  }));

export const fieldsOf = (rows: readonly Row[]): RunnerFormField[] =>
  rows
    .filter((row) => row.enabled && row.key.trim() !== '')
    .map((row) =>
      row.description === FILE_NOTE
        ? { name: row.key.trim(), file: row.value }
        : { name: row.key.trim(), value: row.value },
    );

export const emptyField = (): Row => ({
  id: newId('row'),
  enabled: true,
  key: '',
  value: '',
  description: '',
});

/** A problem in JSON text, with where it is (1-based). */
export type JsonProblem = Readonly<{ message: string; line: number; column: number }>;

/**
 * Bare `{{variables}}` (outside strings) are stand-ins for values the engine fills in. To check the text they become a
 * number padded to the same length, so a problem's line and column still point into the text as typed. To read its
 * values (`quote`) they become strings, so the variable carries over to another mode.
 */
function standIns(text: string, quote = false): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? '';
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
      continue;
    }
    const match = /^\{\{\s*(?:\$appUser:[^{}\s]{1,64}|\$?[A-Za-z0-9_.-]+)\s*\}\}/.exec(
      text.slice(index),
    );
    if (match !== null) {
      out += quote ? JSON.stringify(match[0]) : `0${' '.repeat(match[0].length - 1)}`;
      index += match[0].length - 1;
      continue;
    }
    out += char;
  }
  return out;
}

function parseStrict(text: string): { ok: true; value: unknown } | { ok: false; error: Error } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/** A JSON body's value, with bare `{{variables}}` read as strings; undefined when it isn't JSON. */
export const parseJsonBody = (text: string): unknown => parseLoose(text);

function parseLoose(text: string): unknown {
  const parsed = parseStrict(standIns(text, true));
  return parsed.ok ? parsed.value : undefined;
}

function place(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset).split('\n');
  return { line: before.length, column: (before.at(-1)?.length ?? 0) + 1 };
}

/** What is wrong with a JSON body, or `null` when it parses (empty text is fine: nothing is sent). */
export function jsonProblem(text: string): JsonProblem | null {
  if (text.trim() === '') return null;
  const parsed = parseStrict(standIns(text));
  if (parsed.ok) return null;
  const raw = parsed.error.message;
  const lineColumn = /line (\d+) column (\d+)/.exec(raw);
  const position = /position (\d+)/.exec(raw);
  const at =
    lineColumn !== null
      ? { line: Number(lineColumn[1]), column: Number(lineColumn[2]) }
      : place(text, position === null ? text.length : Number(position[1]));
  const message = raw
    .replace(/^JSON\.parse: /, '')
    .replace(/ in JSON at position \d+.*$/, '')
    .replace(/ at line \d+ column \d+ of the JSON data$/, '')
    .replace(/, "[\s\S]*$/, '')
    .replace(/\s*\(line \d+ column \d+\)$/, '');
  return { message, ...at };
}

/** GraphQL variables must be a JSON object, or empty. */
export function variablesProblem(text: string): string | null {
  if (text.trim() === '') return null;
  const problem = jsonProblem(text);
  if (problem !== null)
    return `${problem.message}, line ${String(problem.line)}, column ${String(problem.column)}.`;
  const value = parseLoose(text);
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? null
    : 'Variables must be a JSON object, like {"id": 1}.';
}

/** The body as the mode's short name for the parts list. */
export const modeLabel = (request: RunnerRequest): string => {
  const mode = modeOf(request);
  return mode === 'none' ? '' : (BODY_MODES.find((item) => item.id === mode)?.label ?? '');
};

/** Sets the body without touching anything else. */
export function withBody(request: RunnerRequest, body: RunnerBody): RunnerRequest {
  return { ...request, body };
}
