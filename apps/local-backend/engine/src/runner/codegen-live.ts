import { dart, headerMap, indent, js, kotlin, swift } from './codegen-text.ts';
import { RunnerSendError } from './send.ts';
import type { CodeTarget, RunnerHeader, RunnerRequest } from './request.ts';

/**
 * Live requests in the Code sheet (T17.E7): a request whose method is `WS` (a WebSocket) or `SSE` (an event stream) is
 * written with each language's realtime client. Only the languages that have one are offered, as the design says.
 */
export const LIVE_TARGETS = ['fetch', 'swift', 'kotlin', 'dart'] as const satisfies readonly CodeTarget[];
type LiveTarget = (typeof LIVE_TARGETS)[number];
type LiveKind = 'websocket' | 'sse';

const PROTOCOL = 'sec-websocket-protocol';

export function liveKindOf(method: string): LiveKind | undefined {
  const upper = method.toUpperCase();
  return upper === 'WS' ? 'websocket' : upper === 'SSE' ? 'sse' : undefined;
}

const LABELS: Record<LiveKind, Record<LiveTarget, string>> = {
  websocket: { fetch: 'JavaScript (WebSocket)', swift: 'Swift (URLSession)', kotlin: 'Kotlin (OkHttp)', dart: 'Dart (dart:io)' },
  sse: { fetch: 'JavaScript (fetch)', swift: 'Swift (URLSession)', kotlin: 'Kotlin (OkHttp)', dart: 'Dart (http)' },
};

/** The subprotocols a WebSocket offers, from its `Sec-WebSocket-Protocol` header, and the other headers. */
function split(request: RunnerRequest): { protocols: string[]; headers: RunnerHeader[] } {
  const protocols = request.headers
    .filter((header) => header.name.toLowerCase() === PROTOCOL)
    .flatMap((header) => header.value.split(','))
    .map((value) => value.trim())
    .filter((value) => value !== '');
  return { protocols: [...new Set(protocols)], headers: request.headers.filter((header) => header.name.toLowerCase() !== PROTOCOL) };
}

/** An event stream is a GET, or a POST when it has a body, and asks for `text/event-stream` unless it says otherwise. */
function stream(request: RunnerRequest): { method: string; headers: RunnerHeader[]; body: string | undefined } {
  const body = request.body !== undefined && 'text' in request.body ? request.body.text : undefined;
  const accept = request.headers.some((header) => header.name.toLowerCase() === 'accept');
  return { method: body === undefined ? 'GET' : 'POST', headers: accept ? request.headers : [{ name: 'Accept', value: 'text/event-stream' }, ...request.headers], body };
}

function websocketJs(request: RunnerRequest): string {
  const { protocols, headers } = split(request);
  const lines: string[] = [];
  if (headers.length > 0) lines.push(`// A browser WebSocket can't send headers, so these are left out: ${headers.map((header) => header.name).join(', ')}.`);
  lines.push(
    `const socket = new WebSocket(${js(request.url)}${protocols.length > 0 ? `, ${JSON.stringify(protocols)}` : ''});`,
    "socket.addEventListener('open', () => console.log('open', socket.protocol));",
    "socket.addEventListener('message', (event) => console.log(event.data));",
    "socket.addEventListener('close', (event) => console.log('closed', event.code, event.reason));",
  );
  return lines.join('\n');
}

function sseJs(request: RunnerRequest): string {
  const { method, headers, body } = stream(request);
  const options = [`  method: ${js(method)},`, `  headers: {\n${headerMap(headers).map(([name, value]) => `    ${js(name)}: ${js(value)},`).join('\n')}\n  },`];
  if (body !== undefined) options.push(`  body: ${js(body)},`);
  return [
    `const response = await fetch(${js(request.url)}, {\n${options.join('\n')}\n});`,
    'const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();',
    'for (;;) {',
    '  const { value, done } = await reader.read();',
    '  if (done) break;',
    '  console.log(value);',
    '}',
  ].join('\n');
}

function swiftRequest(request: RunnerRequest, method: string | undefined, headers: readonly RunnerHeader[], body: string | undefined): string[] {
  const lines = ['import Foundation', '', `var request = URLRequest(url: URL(string: ${swift(request.url)})!)`];
  if (method !== undefined) lines.push(`request.httpMethod = ${swift(method)}`);
  const seen = new Set<string>();
  for (const header of headers) {
    const key = header.name.toLowerCase();
    lines.push(`request.${seen.has(key) ? 'addValue' : 'setValue'}(${swift(header.value)}, forHTTPHeaderField: ${swift(header.name)})`);
    seen.add(key);
  }
  if (body !== undefined) lines.push(`request.httpBody = Data(${swift(body)}.utf8)`);
  return lines;
}

function websocketSwift(request: RunnerRequest): string {
  return [
    ...swiftRequest(request, undefined, request.headers, undefined),
    '',
    'let task = URLSession.shared.webSocketTask(with: request)',
    'task.resume()',
    'while true {',
    '    switch try await task.receive() {',
    '    case .string(let text): print(text)',
    '    case .data(let data): print(data)',
    '    @unknown default: break',
    '    }',
    '}',
  ].join('\n');
}

function sseSwift(request: RunnerRequest): string {
  const { method, headers, body } = stream(request);
  return [...swiftRequest(request, method, headers, body), '', 'let (bytes, _) = try await URLSession.shared.bytes(for: request)', 'for try await line in bytes.lines {', '    print(line)', '}'].join('\n');
}

function kotlinRequest(request: RunnerRequest, headers: readonly RunnerHeader[], post: string | undefined): string {
  const builder = ['val request = Request.Builder()', `    .url(${kotlin(request.url)})`];
  if (post !== undefined) builder.push(`    .post(${post})`);
  for (const header of headers) builder.push(`    .addHeader(${kotlin(header.name)}, ${kotlin(header.value)})`);
  builder.push('    .build()');
  return builder.join('\n');
}

function websocketKotlin(request: RunnerRequest): string {
  return [
    'import okhttp3.OkHttpClient',
    'import okhttp3.Request',
    'import okhttp3.Response',
    'import okhttp3.WebSocket',
    'import okhttp3.WebSocketListener',
    '',
    'val client = OkHttpClient()',
    kotlinRequest(request, request.headers, undefined),
    '',
    'client.newWebSocket(request, object : WebSocketListener() {',
    '    override fun onOpen(webSocket: WebSocket, response: Response) = println("open ${response.code}")',
    '    override fun onMessage(webSocket: WebSocket, text: String) = println(text)',
    '    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = println("closed $code $reason")',
    '    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = println("failed ${t.message}")',
    '})',
  ].join('\n');
}

function sseKotlin(request: RunnerRequest): string {
  const { headers, body } = stream(request);
  const imports = ['okhttp3.OkHttpClient', 'okhttp3.Request'];
  const lines = ['val client = OkHttpClient()'];
  if (body !== undefined) {
    imports.push('okhttp3.RequestBody.Companion.toRequestBody');
    lines.push(`val body = ${kotlin(body)}.toRequestBody()`);
  }
  lines.push(
    kotlinRequest(request, headers, body === undefined ? undefined : 'body'),
    '',
    'client.newCall(request).execute().use { response ->',
    '    val source = response.body!!.source()',
    '    while (!source.exhausted()) println(source.readUtf8Line())',
    '}',
  );
  return [...imports.sort().map((name) => `import ${name}`), '', ...lines].join('\n');
}

const dartMap = (headers: readonly RunnerHeader[]): string => `{\n${headerMap(headers).map(([name, value]) => `    ${dart(name)}: ${dart(value)},`).join('\n')}\n  }`;

function websocketDart(request: RunnerRequest): string {
  const { protocols, headers } = split(request);
  const options = [
    ...(protocols.length > 0 ? [`protocols: [${protocols.map(dart).join(', ')}]`] : []),
    ...(headers.length > 0 ? [`headers: ${indent(dartMap(headers), 2)}`] : []),
  ];
  return [
    "import 'dart:io';",
    '',
    'Future<void> main() async {',
    `  final socket = await WebSocket.connect(${dart(request.url)}${options.length > 0 ? `,\n    ${options.join(',\n    ')}` : ''});`,
    '  socket.listen(print, onDone: () => print(\'closed ${socket.closeCode} ${socket.closeReason}\'));',
    '}',
  ].join('\n');
}

function sseDart(request: RunnerRequest): string {
  const { method, headers, body } = stream(request);
  const lines = [
    "import 'dart:convert';",
    '',
    "import 'package:http/http.dart' as http;",
    '',
    'Future<void> main() async {',
    `  final request = http.Request(${dart(method)}, Uri.parse(${dart(request.url)}));`,
    `  request.headers.addAll(${dartMap(headers)});`,
  ];
  if (body !== undefined) lines.push(`  request.body = ${dart(body)};`);
  lines.push('  final response = await http.Client().send(request);', '  await response.stream.transform(utf8.decoder).transform(const LineSplitter()).forEach(print);', '}');
  return lines.join('\n');
}

const WRITERS: Record<LiveKind, Record<LiveTarget, (request: RunnerRequest) => string>> = {
  websocket: { fetch: websocketJs, swift: websocketSwift, kotlin: websocketKotlin, dart: websocketDart },
  sse: { fetch: sseJs, swift: sseSwift, kotlin: sseKotlin, dart: sseDart },
};

const isLiveTarget = (target: CodeTarget): target is LiveTarget => (LIVE_TARGETS as readonly string[]).includes(target);

/** A live request as code, or a refusal for a language without a realtime client. */
export function liveCode(request: RunnerRequest, kind: LiveKind, target: CodeTarget): { label: string; code: string } {
  if (!isLiveTarget(target)) throw new RunnerSendError(`${kind === 'websocket' ? 'A WebSocket' : 'An event stream'} request is written in JavaScript, Swift, Kotlin or Dart.`);
  return { label: LABELS[kind][target], code: WRITERS[kind][target](request) };
}
