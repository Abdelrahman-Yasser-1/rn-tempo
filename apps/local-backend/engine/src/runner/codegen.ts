import { toCurl } from './curl.ts';
import { graphqlAsHttp } from './graphql.ts';
import { headerOf, type CodeTarget, type GeneratedCode, type RunnerFormField, type RunnerHeader, type RunnerRequest } from './request.ts';

/** The label each language has in the Code sheet. */
export const CODE_LABELS: Record<CodeTarget, string> = {
  curl: 'cURL',
  fetch: 'JavaScript (fetch)',
  axios: 'JavaScript (axios)',
  python: 'Python (requests)',
  swift: 'Swift (URLSession)',
  kotlin: 'Kotlin (OkHttp)',
  dart: 'Dart (http)',
};

// ---- string literals per language

const controlEscape = (char: string, style: 'u4' | 'swift'): string => {
  const code = char.charCodeAt(0);
  return style === 'swift' ? `\\u{${code.toString(16)}}` : `\\u${code.toString(16).padStart(4, '0')}`;
};

/** A double-quoted string literal that JavaScript, Python and JSON all read the same way. */
const js = (text: string): string => JSON.stringify(text);

/** A Swift string literal: `\(` would start an interpolation, so every backslash is escaped. */
const swift = (text: string): string =>
  `"${text.replace(/[\\"\n\r\t]|[\u0000-\u001f\u007f]/g, (char) => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? controlEscape(char, 'swift'))}"`;

/** A Kotlin string literal: `$` would start a template. */
const kotlin = (text: string): string =>
  `"${text.replace(/[\\"$\n\r\t]|[\u0000-\u001f\u007f]/g, (char) => ({ '\\': '\\\\', '"': '\\"', $: '\\$', '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? controlEscape(char, 'u4'))}"`;

/** A Dart string literal in single quotes: `$` would start an interpolation. */
const dart = (text: string): string =>
  `'${text.replace(/[\\'$\n\r\t]|[\u0000-\u001f\u007f]/g, (char) => ({ '\\': '\\\\', "'": "\\'", $: '\\$', '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? controlEscape(char, 'u4'))}'`;

const indent = (text: string, spaces: number): string => text.replace(/\n/g, `\n${' '.repeat(spaces)}`);

/** The JSON body as a value, or undefined when its text is not JSON (it is then sent as text). */
function jsonValue(request: RunnerRequest): { value: unknown } | undefined {
  if (request.body?.kind !== 'json') return undefined;
  try {
    return { value: JSON.parse(request.body.text) as unknown };
  } catch {
    return undefined;
  }
}

/** A JSON value as a Python literal (`True`, `False`, `None`), indented like `json.dumps(indent=4)`. */
function python(value: unknown, depth = 0): string {
  const pad = '    '.repeat(depth + 1);
  const close = '    '.repeat(depth);
  if (value === null) return 'None';
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'None';
  if (typeof value === 'string') return js(value);
  if (Array.isArray(value)) return value.length === 0 ? '[]' : `[\n${value.map((item) => `${pad}${python(item, depth + 1)}`).join(',\n')},\n${close}]`;
  const entries = Object.entries(value as Record<string, unknown>);
  return entries.length === 0 ? '{}' : `{\n${entries.map(([key, item]) => `${pad}${js(key)}: ${python(item, depth + 1)}`).join(',\n')},\n${close}}`;
}

/**
 * Headers for languages that keep them in a map: repeated names are joined (`, `, or `; ` for Cookie), as HTTP allows.
 * `skip` leaves out headers the library sets itself (a multipart Content-Type with its boundary).
 */
function headerMap(headers: readonly RunnerHeader[], skip: (name: string) => boolean = () => false): [string, string][] {
  const merged = new Map<string, { name: string; values: string[] }>();
  for (const header of headers) {
    if (skip(header.name)) continue;
    const key = header.name.toLowerCase();
    const entry = merged.get(key) ?? { name: header.name, values: [] };
    entry.values.push(header.value);
    merged.set(key, entry);
  }
  return [...merged.values()].map((entry) => [entry.name, entry.values.join(entry.name.toLowerCase() === 'cookie' ? '; ' : ', ')]);
}

const isContentType = (name: string): boolean => name.toLowerCase() === 'content-type';
const fileName = (path: string): string => path.split(/[\\/]/).pop() ?? path;
const fields = (request: RunnerRequest): RunnerFormField[] => (request.body?.kind === 'form' ? request.body.fields : []);
const isForm = (request: RunnerRequest): boolean => request.body?.kind === 'form';

// ---- one generator per language

function fetchCode(request: RunnerRequest): string {
  const lines: string[] = [];
  const form = isForm(request);
  if (form) {
    lines.push('const form = new FormData();');
    for (const field of fields(request)) {
      if ('file' in field) lines.push(`form.append(${js(field.name)}, new Blob([/* the contents of ${field.file.replace(/\*\//g, '* /')} */]), ${js(fileName(field.file))});`);
      else lines.push(`form.append(${js(field.name)}, ${js(field.value)});`);
    }
    lines.push('');
  }
  const options: string[] = [`  method: ${js(request.method)},`];
  const headers = headerMap(request.headers, form ? isContentType : undefined);
  if (headers.length > 0) options.push(`  headers: {\n${headers.map(([name, value]) => `    ${js(name)}: ${js(value)},`).join('\n')}\n  },`);
  const parsed = jsonValue(request);
  if (form) options.push('  body: form,');
  else if (parsed !== undefined) options.push(`  body: JSON.stringify(${indent(JSON.stringify(parsed.value, null, 2), 2)}),`);
  else if (request.body !== undefined && 'text' in request.body) options.push(`  body: ${js(request.body.text)},`);
  lines.push(`const response = await fetch(${js(request.url)}, {\n${options.join('\n')}\n});`, 'console.log(response.status, await response.text());');
  return lines.join('\n');
}

function axiosCode(request: RunnerRequest): string {
  const lines = ["import axios from 'axios';", ''];
  const form = isForm(request);
  if (form) {
    lines.push('const form = new FormData();');
    for (const field of fields(request)) {
      if ('file' in field) lines.push(`form.append(${js(field.name)}, new Blob([/* the contents of ${field.file.replace(/\*\//g, '* /')} */]), ${js(fileName(field.file))});`);
      else lines.push(`form.append(${js(field.name)}, ${js(field.value)});`);
    }
    lines.push('');
  }
  const options: string[] = [`  method: ${js(request.method.toLowerCase())},`, `  url: ${js(request.url)},`];
  const headers = headerMap(request.headers, form ? isContentType : undefined);
  if (headers.length > 0) options.push(`  headers: {\n${headers.map(([name, value]) => `    ${js(name)}: ${js(value)},`).join('\n')}\n  },`);
  const parsed = jsonValue(request);
  if (form) options.push('  data: form,');
  else if (parsed !== undefined) options.push(`  data: ${indent(JSON.stringify(parsed.value, null, 2), 2)},`);
  else if (request.body !== undefined && 'text' in request.body) options.push(`  data: ${js(request.body.text)},`);
  // axios parses JSON answers and turns text into an object when it can; `transformResponse` would keep the raw text.
  lines.push(`const response = await axios({\n${options.join('\n')}\n});`, 'console.log(response.status, response.data);');
  return lines.join('\n');
}

const PYTHON_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

function pythonCode(request: RunnerRequest): string {
  const form = isForm(request);
  const args: string[] = [];
  const call = PYTHON_METHODS.has(request.method) ? `requests.${request.method.toLowerCase()}(` : `requests.request(\n    ${js(request.method)},`;
  args.push(`    ${js(request.url)},`);
  const parsed = jsonValue(request);
  // requests sets Content-Type itself for json= and files=; a header given here would replace the multipart boundary.
  const plainJson = parsed !== undefined && /^application\/json\s*(;|$)/i.test(headerOf(request, 'content-type') ?? 'application/json');
  const headers = headerMap(request.headers, form || plainJson ? isContentType : undefined);
  if (headers.length > 0) args.push(`    headers={\n${headers.map(([name, value]) => `        ${js(name)}: ${js(value)},`).join('\n')}\n    },`);
  if (form) {
    const values = fields(request).filter((field): field is { name: string; value: string } => !('file' in field));
    const files = fields(request).filter((field): field is { name: string; file: string } => 'file' in field);
    if (values.length > 0) args.push(`    data={\n${values.map((field) => `        ${js(field.name)}: ${js(field.value)},`).join('\n')}\n    },`);
    args.push(`    files={\n${files.map((field) => `        ${js(field.name)}: open(${js(field.file)}, "rb"),`).join('\n')}\n    },`);
  } else if (parsed !== undefined) {
    args.push(`    json=${indent(python(parsed.value), 4)},`);
  } else if (request.body !== undefined && 'text' in request.body) {
    args.push(`    data=${js(request.body.text)},`);
  }
  return ['import requests', '', `response = ${call}\n${args.join('\n')}\n)`, 'print(response.status_code, response.text)'].join('\n');
}

function swiftCode(request: RunnerRequest): string {
  const lines = ['import Foundation', '', `var request = URLRequest(url: URL(string: ${swift(request.url)})!)`, `request.httpMethod = ${swift(request.method)}`];
  const form = isForm(request);
  const seen = new Set<string>();
  for (const header of request.headers) {
    if (form && isContentType(header.name)) continue;
    const key = header.name.toLowerCase();
    lines.push(`request.${seen.has(key) ? 'addValue' : 'setValue'}(${swift(header.value)}, forHTTPHeaderField: ${swift(header.name)})`);
    seen.add(key);
  }
  if (form) {
    // Swift literals for the multipart frame; a field name or value inside one is escaped with `inner`.
    const inner = (text: string): string => swift(text).slice(1, -1);
    lines.push(
      '',
      'let boundary = "Boundary-\\(UUID().uuidString)"',
      'request.setValue("multipart/form-data; boundary=\\(boundary)", forHTTPHeaderField: "Content-Type")',
      'var body = Data()',
    );
    for (const field of fields(request)) {
      if ('file' in field) {
        lines.push(
          `body.append(Data("--\\(boundary)\\r\\nContent-Disposition: form-data; name=\\"${inner(field.name)}\\"; filename=\\"${inner(fileName(field.file))}\\"\\r\\n\\r\\n".utf8))`,
          `body.append(try Data(contentsOf: URL(fileURLWithPath: ${swift(field.file)})))`,
          'body.append(Data("\\r\\n".utf8))',
        );
      } else {
        lines.push(`body.append(Data("--\\(boundary)\\r\\nContent-Disposition: form-data; name=\\"${inner(field.name)}\\"\\r\\n\\r\\n${inner(field.value)}\\r\\n".utf8))`);
      }
    }
    lines.push('body.append(Data("--\\(boundary)--\\r\\n".utf8))', 'request.httpBody = body');
  } else if (request.body !== undefined && 'text' in request.body) {
    lines.push(`request.httpBody = Data(${swift(request.body.text)}.utf8)`);
  }
  lines.push('', 'let (data, response) = try await URLSession.shared.data(for: request)', 'print((response as? HTTPURLResponse)?.statusCode ?? 0, String(decoding: data, as: UTF8.self))');
  return lines.join('\n');
}

/** OkHttp refuses a body on GET and HEAD and needs one on POST, PUT and PATCH. */
const NEEDS_BODY = new Set(['POST', 'PUT', 'PATCH']);
const NO_BODY = new Set(['GET', 'HEAD']);

function kotlinCode(request: RunnerRequest): string {
  const imports = new Set(['okhttp3.OkHttpClient', 'okhttp3.Request']);
  const lines: string[] = ['val client = OkHttpClient()'];
  const form = isForm(request);
  let bodyName = 'null';
  if (form) {
    imports.add('okhttp3.MultipartBody');
    const parts = ['val body = MultipartBody.Builder()', '    .setType(MultipartBody.FORM)'];
    for (const field of fields(request)) {
      if ('file' in field) {
        imports.add('okhttp3.RequestBody.Companion.asRequestBody').add('java.io.File');
        parts.push(`    .addFormDataPart(${kotlin(field.name)}, ${kotlin(fileName(field.file))}, File(${kotlin(field.file)}).asRequestBody())`);
      } else {
        parts.push(`    .addFormDataPart(${kotlin(field.name)}, ${kotlin(field.value)})`);
      }
    }
    parts.push('    .build()');
    lines.push(parts.join('\n'));
    bodyName = 'body';
  } else if (request.body !== undefined && 'text' in request.body && !NO_BODY.has(request.method)) {
    imports.add('okhttp3.RequestBody.Companion.toRequestBody');
    const type = headerOf(request, 'content-type');
    if (type !== undefined) imports.add('okhttp3.MediaType.Companion.toMediaType');
    lines.push(`val body = ${kotlin(request.body.text)}.toRequestBody(${type === undefined ? '' : `${kotlin(type)}.toMediaType()`})`);
    bodyName = 'body';
  } else if (NEEDS_BODY.has(request.method)) {
    imports.add('okhttp3.RequestBody.Companion.toRequestBody');
    lines.push('val body = "".toRequestBody()');
    bodyName = 'body';
  }
  const builder = ['val request = Request.Builder()', `    .url(${kotlin(request.url)})`, `    .method(${kotlin(request.method)}, ${bodyName})`];
  // The body carries the Content-Type (OkHttp sets the header from it, with the multipart boundary).
  for (const header of request.headers) if (!(bodyName === 'body' && isContentType(header.name))) builder.push(`    .addHeader(${kotlin(header.name)}, ${kotlin(header.value)})`);
  builder.push('    .build()');
  lines.push(builder.join('\n'), '', 'client.newCall(request).execute().use { response ->', '    println("${response.code} ${response.body?.string()}")', '}');
  return [...[...imports].sort().map((name) => `import ${name}`), '', ...lines].join('\n');
}

function dartCode(request: RunnerRequest): string {
  const form = isForm(request);
  const lines = ["import 'package:http/http.dart' as http;", '', 'Future<void> main() async {'];
  lines.push(`  final request = http.${form ? 'MultipartRequest' : 'Request'}(${dart(request.method)}, Uri.parse(${dart(request.url)}));`);
  const headers = headerMap(request.headers, form ? isContentType : undefined);
  if (headers.length > 0) lines.push(`  request.headers.addAll({\n${headers.map(([name, value]) => `    ${dart(name)}: ${dart(value)},`).join('\n')}\n  });`);
  if (form) {
    for (const field of fields(request)) {
      if ('file' in field) lines.push(`  request.files.add(await http.MultipartFile.fromPath(${dart(field.name)}, ${dart(field.file)}));`);
      else lines.push(`  request.fields[${dart(field.name)}] = ${dart(field.value)};`);
    }
  } else if (request.body !== undefined && 'text' in request.body) {
    lines.push(`  request.body = ${dart(request.body.text)};`);
  }
  lines.push('  final response = await http.Response.fromStream(await request.send());', "  print('${response.statusCode} ${response.body}');", '}');
  return lines.join('\n');
}

const GENERATORS: Record<CodeTarget, (request: RunnerRequest) => string> = {
  curl: toCurl,
  fetch: fetchCode,
  axios: axiosCode,
  python: pythonCode,
  swift: swiftCode,
  kotlin: kotlinCode,
  dart: dartCode,
};

/** The request as code in one language. `{{variables}}` are written as they are. */
export function generateCode(request: RunnerRequest, target: CodeTarget): GeneratedCode {
  // A GraphQL body is written as what goes on the wire: a JSON body, or the query string of a GET.
  const http = graphqlAsHttp(request, false);
  return { target, label: CODE_LABELS[target], code: GENERATORS[target](http.ok ? http.request : request) };
}
