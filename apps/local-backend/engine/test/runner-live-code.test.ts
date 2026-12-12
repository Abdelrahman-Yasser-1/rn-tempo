import { afterEach, describe, expect, it } from 'vitest';

import { generateCode } from '../src/runner/codegen.ts';
import type { RunnerRequest } from '../src/runner/request.ts';
import type { BackendInput } from '../src/schema.ts';
import type { GeneratedCode } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const socket: RunnerRequest = {
  method: 'WS',
  url: 'wss://{{host}}/live',
  headers: [
    { name: 'Authorization', value: 'Bearer {{token}}' },
    { name: 'Sec-WebSocket-Protocol', value: 'graphql-ws, json' },
  ],
};
const events: RunnerRequest = { method: 'SSE', url: 'https://x.test/events', headers: [{ name: 'X-Team', value: 'shop' }] };

describe('request runner: live requests as code', () => {
  it('writes a WebSocket with each realtime client', () => {
    const js = generateCode(socket, 'fetch');
    expect(js.label).toBe('JavaScript (WebSocket)');
    expect(js.code).toContain(`new WebSocket("wss://{{host}}/live", ["graphql-ws","json"])`);
    expect(js.code).toContain("can't send headers, so these are left out: Authorization.");

    const swift = generateCode(socket, 'swift').code;
    expect(swift).toContain('URLSession.shared.webSocketTask(with: request)');
    expect(swift).toContain('request.setValue("graphql-ws, json", forHTTPHeaderField: "Sec-WebSocket-Protocol")');
    expect(swift).not.toContain('httpMethod');

    const kotlin = generateCode(socket, 'kotlin').code;
    expect(kotlin).toContain('client.newWebSocket(request, object : WebSocketListener() {');
    expect(kotlin).toContain('.addHeader("Authorization", "Bearer {{token}}")');

    const dart = generateCode(socket, 'dart');
    expect(dart.label).toBe('Dart (dart:io)');
    expect(dart.code).toContain("WebSocket.connect('wss://{{host}}/live',");
    expect(dart.code).toContain("protocols: ['graphql-ws', 'json']");
    expect(dart.code).toContain("'Authorization': 'Bearer {{token}}',");
    expect(dart.code).not.toContain('Sec-WebSocket-Protocol');
  });

  it('writes an event stream as a GET, or a POST with a body, asking for text/event-stream', () => {
    const js = generateCode(events, 'fetch');
    expect(js.label).toBe('JavaScript (fetch)');
    expect(js.code).toContain('method: "GET",');
    expect(js.code).toContain('"Accept": "text/event-stream",');
    expect(js.code).toContain('getReader()');

    const posted = generateCode({ ...events, headers: [{ name: 'Accept', value: 'text/plain' }], body: { kind: 'json', text: '{"from":1}' } }, 'kotlin').code;
    expect(posted).toContain('.post(body)');
    expect(posted).toContain('.addHeader("Accept", "text/plain")');
    expect(posted).not.toContain('text/event-stream');
    expect(posted).toContain('source.readUtf8Line()');

    expect(generateCode(events, 'swift').code).toContain('for try await line in bytes.lines {');
    const dart = generateCode({ ...events, body: { kind: 'text', text: 'go' } }, 'dart').code;
    expect(dart).toContain("http.Request('POST', Uri.parse('https://x.test/events'))");
    expect(dart).toContain("request.body = 'go';");
  });

  it('refuses a language without a realtime client', () => {
    expect(() => generateCode(socket, 'curl')).toThrow('A WebSocket request is written in JavaScript, Swift, Kotlin or Dart.');
    expect(() => generateCode(events, 'python')).toThrow('An event stream request is written in');
  });

  it('answers 400 from POST /__admin/runner/code for such a language', async () => {
    const backend: BackendInput = { name: 'live', endpoints: [] };
    const { backend: running } = await serve(backend);
    const admin = (body: unknown): Promise<Response> =>
      fetch(`http://127.0.0.1:${String(running.admin.port)}/__admin/runner/code`, { method: 'POST', headers: { authorization: `Bearer ${running.admin.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const ok = await admin({ request: socket, target: 'kotlin' });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as GeneratedCode).label).toBe('Kotlin (OkHttp)');
    const refused = await admin({ request: socket, target: 'axios' });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { detail: string }).detail).toContain('JavaScript, Swift, Kotlin or Dart');
  });
});
