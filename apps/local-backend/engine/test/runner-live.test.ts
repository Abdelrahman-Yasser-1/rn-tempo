import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import { crudEndpoints } from '../src/folder.ts';
import { LiveClients, liveUrl, parseLiveOpen, SseReader } from '../src/runner/live.ts';
import type { BackendInput } from '../src/schema.ts';
import type { RunnerLiveMessage, RunnerLiveRead, RunnerLiveSession } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

const servers: { close: () => void }[] = [];

afterEach(async () => {
  await stopAll();
  for (const server of servers.splice(0)) server.close();
});

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: unknown & { detail?: string } }>;

async function admin(options: Parameters<typeof serve>[1] = {}): Promise<Call> {
  const { backend } = await serve(todos(), options);
  return async (method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
      method,
      headers: { authorization: `Bearer ${backend.admin.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: (await response.json()) as { detail?: string } };
  };
}

/** A WebSocket server that echoes text, answers "bin" with bytes, closes on "bye", and records the handshake. */
async function echoServer(): Promise<{ port: number; handshakes: { headers: Record<string, unknown>; protocol: string }[] }> {
  const handshakes: { headers: Record<string, unknown>; protocol: string }[] = [];
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1', handleProtocols: (protocols) => (protocols.has('chat.v2') ? 'chat.v2' : false) });
  servers.push(wss);
  wss.on('connection', (socket, request) => {
    handshakes.push({ headers: request.headers, protocol: socket.protocol });
    socket.send('welcome');
    socket.on('message', (data, isBinary) => {
      const text = String(data);
      if (text === 'bye') socket.close(4000, 'done');
      else if (text === 'bin') socket.send(Buffer.from([0, 1, 2]));
      else socket.send(isBinary ? data : `echo: ${text}`);
    });
  });
  await new Promise((resolve) => wss.on('listening', resolve));
  return { port: (wss.address() as AddressInfo).port, handshakes };
}

async function httpServer(handle: (request: IncomingMessage, response: ServerResponse) => void): Promise<number> {
  const server: Server = createServer(handle);
  servers.push({ close: () => server.closeAllConnections() === undefined && server.close() });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

const until = async (check: () => Promise<boolean>): Promise<void> => {
  for (let tries = 0; tries < 100; tries += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Timed out waiting.');
};

const read = async (call: Call, id: string, after = 0): Promise<RunnerLiveRead> => (await call('GET', `/runner/live/${id}?after=${String(after)}`)).json as RunnerLiveRead;

describe('live connections: reading the input and the stream', () => {
  it('checks what a live connection asks for', () => {
    const request = { method: 'GET', url: 'ws://localhost:1/{{path}}', headers: [] };
    expect(parseLiveOpen({ kind: 'websocket', request, variables: { path: 'chat' }, protocols: ['chat.v2', 'chat.v2'] })).toMatchObject({ kind: 'websocket', protocols: ['chat.v2'], request: { url: 'ws://localhost:1/chat' } });
    expect(() => parseLiveOpen({ kind: 'mqtt', request })).toThrow(/"kind"/);
    expect(() => parseLiveOpen({ kind: 'sse', request, protocols: ['x'] })).toThrow(/an event stream has none/);
    expect(() => parseLiveOpen({ kind: 'websocket', request, protocols: ['a b'] })).toThrow(/subprotocol name/);
    expect(() => parseLiveOpen({ kind: 'websocket', request: { ...request, body: { kind: 'text', text: 'x' } }, variables: { path: 'p' } })).toThrow(/has no body/);
    expect(() => parseLiveOpen({ kind: 'websocket', request, extra: 1 })).toThrow(/"extra" is not part/);
    expect(() => parseLiveOpen({ kind: 'websocket', request })).toThrow(/No value for \{\{path\}\}/);
  });

  it('takes ws: and wss: for a WebSocket only, and checks the address', () => {
    const open = { allowPrivate: true, requireHttps: false };
    expect(liveUrl('wss://example.com/socket', 'websocket', open).href).toBe('https://example.com/socket');
    expect(() => liveUrl('ws://example.com/', 'sse', open)).toThrow(/http: or https:/);
    expect(() => liveUrl('ftp://example.com/', 'websocket', open)).toThrow(/ws:, wss:/);
    expect(() => liveUrl('ws://127.0.0.1/', 'websocket', { allowPrivate: false, requireHttps: true })).toThrow();
  });

  it('reads an event stream as the standard does', () => {
    const seen: unknown[] = [];
    const reader = new SseReader((message) => seen.push(message));
    reader.push(Buffer.from('﻿: comment\nevent: price\nid: 7\ndata: {"a":\ndata:  1}\r'));
    reader.push(Buffer.from('\n\r\ndata: plain\n\nevent: empty\n\nretry: 10\ndata\n\n'));
    // A multi-byte character split across chunks.
    const euro = Buffer.from('data: €\n\n');
    reader.push(euro.subarray(0, 8));
    reader.push(euro.subarray(8));
    expect(seen).toEqual([
      { data: '{"a":\n 1}', truncated: false, event: 'price', eventId: '7' },
      { data: 'plain', truncated: false, eventId: '7' },
      { data: '', truncated: false, eventId: '7' },
      { data: '€', truncated: false, eventId: '7' },
    ]);
  });
});

describe('live connections: a WebSocket from a local engine', () => {
  it('opens, receives, sends, and reads with after', async () => {
    const call = await admin();
    const echo = await echoServer();
    const opened = await call('POST', '/runner/live', {
      kind: 'websocket',
      request: { method: 'GET', url: `ws://localhost:${String(echo.port)}/chat?room={{room}}`, headers: [{ name: 'Authorization', value: 'Bearer t1' }, { name: 'Sec-WebSocket-Protocol', value: 'ignored' }] },
      variables: { room: '5' },
      protocols: ['chat.v1', 'chat.v2'],
    });
    expect(opened.status).toBe(201);
    const session = opened.json as RunnerLiveSession;
    expect(session).toMatchObject({ kind: 'websocket', url: `ws://localhost:${String(echo.port)}/chat?room=5`, state: 'open', status: 101, protocol: 'chat.v2' });
    expect(echo.handshakes[0]?.headers.authorization).toBe('Bearer t1');
    expect(echo.handshakes[0]?.headers['sec-websocket-protocol']).toBe('chat.v1,chat.v2');

    const sent = await call('POST', `/runner/live/${session.id}/send`, { text: 'hello' });
    expect(sent.json).toMatchObject({ direction: 'out', type: 'text', data: 'hello' });
    await call('POST', `/runner/live/${session.id}/send`, { text: 'bin' });
    await until(async () => (await read(call, session.id)).session.received >= 3);
    const all = await read(call, session.id);
    expect(all.messages.map((message: RunnerLiveMessage) => [message.direction, message.type, message.data])).toEqual([
      ['info', 'info', `Connected to ws://localhost:${String(echo.port)}/chat?room=5 (chat.v2).`],
      ['in', 'text', 'welcome'],
      ['out', 'text', 'hello'],
      ['in', 'text', 'echo: hello'],
      ['out', 'text', 'bin'],
      ['in', 'binary', 'AAEC'],
    ]);
    const later = await read(call, session.id, 4);
    expect(later.messages.map((message) => message.seq)).toEqual([5, 6]);
    expect(later.dropped).toBe(0);
    expect(((await call('GET', '/runner/live')).json as RunnerLiveSession[]).map((entry) => entry.id)).toEqual([session.id]);

    await call('POST', `/runner/live/${session.id}/send`, { text: 'bye' });
    await until(async () => (await read(call, session.id)).session.state === 'closed');
    const closed = await read(call, session.id);
    expect(closed.session.closeReason).toBe('Closed by the server (4000 done).');
    const refused = await call('POST', `/runner/live/${session.id}/send`, { text: 'more' });
    expect(refused.status).toBe(400);
    expect(refused.json.detail).toMatch(/closed/);

    expect((await call('DELETE', `/runner/live/${session.id}`)).status).toBe(200);
    expect((await call('GET', `/runner/live/${session.id}`)).status).toBe(404);
  });

  it('closes from the runner, and explains a connection that fails', async () => {
    const call = await admin();
    const echo = await echoServer();
    const session = (await call('POST', '/runner/live', { kind: 'websocket', request: { method: 'GET', url: `http://127.0.0.1:${String(echo.port)}/`, headers: [] } })).json as RunnerLiveSession;
    expect(session.url).toBe(`ws://127.0.0.1:${String(echo.port)}/`);
    expect((await call('DELETE', `/runner/live/${session.id}`)).json).toEqual({ ok: true });

    const plain = await httpServer((_request, response) => {
      response.writeHead(404).end('no');
    });
    const notSocket = await call('POST', '/runner/live', { kind: 'websocket', request: { method: 'GET', url: `ws://127.0.0.1:${String(plain)}/`, headers: [] } });
    expect(notSocket.status).toBe(502);
    expect(notSocket.json.detail).toMatch(/answered 404 instead of opening a WebSocket/);

    const nothing = await call('POST', '/runner/live', { kind: 'websocket', request: { method: 'GET', url: 'ws://localhost:1/', headers: [] } });
    expect(nothing.status).toBe(502);
    expect(nothing.json.detail).toMatch(/Nothing is listening at localhost:1/);
    expect((await call('POST', '/runner/live/nope/send', { text: 'x' })).status).toBe(404);
    expect((await call('GET', '/runner/live/nope?after=x')).status).toBe(400);
  });
});

describe('live connections: a host with more than one address', () => {
  it('keeps the connection open when an earlier address refused it', async () => {
    const echo = await echoServer();
    // The server listens on 127.0.0.1 only, so the first address (::1) fails before the second one opens.
    const clients = new LiveClients({ allowPrivate: true, requireHttps: false, resolve: () => Promise.resolve(['::1', '127.0.0.1']) });
    try {
      const session = await clients.open(parseLiveOpen({ kind: 'websocket', request: { method: 'GET', url: `ws://echo.test:${String(echo.port)}/`, headers: [] } }));
      expect(session.state).toBe('open');
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(clients.read(session.id, 0).session.state).toBe('open');
    } finally {
      clients.closeAll();
    }
  });
});

describe('live connections: an event stream from a local engine', () => {
  it('opens with the method, headers and body, reads events and sees the end', async () => {
    const call = await admin();
    let seen: { method?: string; accept?: string; body: string } = { body: '' };
    let respond: ServerResponse | undefined;
    const port = await httpServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += String(chunk)));
      request.on('end', () => {
        seen = { method: request.method, accept: request.headers.accept, body };
        response.writeHead(200, { 'content-type': 'text/event-stream' });
        response.write('event: hello\nid: 1\ndata: first\n\n');
        respond = response;
      });
    });
    const session = (await call('POST', '/runner/live', { kind: 'sse', request: { method: 'POST', url: `http://localhost:${String(port)}/stream`, headers: [], body: { kind: 'json', text: '{"prompt":"hi"}' } } })).json as RunnerLiveSession;
    expect(session).toMatchObject({ kind: 'sse', state: 'open', status: 200 });
    expect(seen).toEqual({ method: 'POST', accept: 'text/event-stream', body: '{"prompt":"hi"}' });
    respond?.write('data: second\n\n');
    await until(async () => (await read(call, session.id)).session.received >= 2);
    respond?.end();
    await until(async () => (await read(call, session.id)).session.state === 'closed');
    const all = await read(call, session.id);
    expect(all.messages.filter((message) => message.direction === 'in').map((message) => [message.type, message.event, message.eventId, message.data])).toEqual([
      ['event', 'hello', '1', 'first'],
      ['event', undefined, '1', 'second'],
    ]);
    expect(all.session.closeReason).toBe('The server ended the stream.');
    const sent = await call('POST', `/runner/live/${session.id}/send`, { text: 'x' });
    expect(sent.json.detail).toMatch(/only receives/);
  });

  it('refuses an answer that is not an event stream', async () => {
    const call = await admin();
    const port = await httpServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end('{}');
    });
    const opened = await call('POST', '/runner/live', { kind: 'sse', request: { method: 'GET', url: `http://127.0.0.1:${String(port)}/`, headers: [] } });
    expect(opened.status).toBe(502);
    expect(opened.json.detail).toMatch(/answered 200 \(application\/json\) instead of an event stream/);
  });
});

describe('live connections: on a team server', () => {
  it('are refused', async () => {
    const call = await admin({ mounted: { prefix: '/b/todo' } });
    const opened = await call('POST', '/runner/live', { kind: 'websocket', request: { method: 'GET', url: 'ws://localhost:1/', headers: [] } });
    expect(opened.status).toBe(400);
    expect(opened.json.detail).toMatch(/local engine only/);
    expect((await call('GET', '/runner/live')).status).toBe(400);
  });
});
