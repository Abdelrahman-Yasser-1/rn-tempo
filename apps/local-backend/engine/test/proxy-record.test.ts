import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { RunningBackend } from '../src/app.ts';
import { MAX_RECORDINGS, ProxyRecorder } from '../src/proxy-record.ts';
import type { BackendInput } from '../src/schema.ts';
import type { ProxyApplyResult, ProxyRecordingList, RunnerResponse } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

let target: Server;
let base = '';

beforeAll(async () => {
  target = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const send = (status: number, body: unknown, headers: Record<string, string> = {}): void => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body));
    };
    req.resume();
    req.on('end', () => {
      if (url.pathname === '/api/orders' && url.searchParams.get('fail') === '1') send(500, { error: 'down' });
      else if (url.pathname === '/api/orders') send(200, [{ id: 1, note: 'use {{name}}' }], { 'x-total-count': '1', 'x-api-key': 'k-123', 'set-cookie': 'sid=abc', etag: '"v1"' });
      else if (url.pathname === '/api/login') send(201, { token: 'real-token', user: { name: 'Ann' } });
      else if (url.pathname === '/api/hello') send(404, { error: 'no such greeting' });
      else if (url.pathname === '/api/page') res.writeHead(200, { 'content-type': 'text/html' }).end('<p>hi</p>');
      else if (url.pathname === '/outside') send(200, { outside: true });
      else send(204, {});
    });
  });
  await new Promise<void>((done) => target.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${String((target.address() as AddressInfo).port)}`;
});

afterAll(async () => {
  target.closeAllConnections();
  await new Promise<void>((done) => target.close(() => done()));
});

afterEach(async () => {
  await stopAll();
});

const definition = (record: boolean): BackendInput => ({
  name: 'shop',
  basePath: '/api',
  endpoints: [
    { id: 'hello', type: 'static', method: 'POST', path: '/hello', body: { mocked: true } },
    { id: 'items', type: 'crud', collection: 'items', action: 'list', method: 'GET', path: '/items' },
  ],
  collections: [{ name: 'items', fields: [{ name: 'title', type: 'string' }] }],
  proxy: { target: base, record },
});

async function backendWith(record: boolean): Promise<{ url: string; dir: string; backend: RunningBackend; admin: (method: string, path: string, body?: unknown) => Promise<Response> }> {
  const { url, dir, backend } = await serve(definition(record));
  const admin = (method: string, path: string, body?: unknown): Promise<Response> =>
    fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
      method,
      headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { url, dir, backend, admin };
}

const response = (status: number): RunnerResponse => ({ url: 'http://t/x', status, statusText: '', headers: [], encoding: 'utf8', body: '{}', size: 2, truncated: false, timing: { totalMs: 1 }, redirects: [], via: 'network' });

describe('proxy recordings: the recorder', () => {
  it('keeps the newest response per method, path and status, counts them, and drops the oldest past the limit', () => {
    const recorder = new ProxyRecorder();
    recorder.add('GET', '/a', response(200), new Date('2026-12-12T10:00:00Z'));
    const again = recorder.add('GET', '/a', response(200), new Date('2026-12-12T10:01:00Z'));
    expect(again).toMatchObject({ key: 'GET /a 200', count: 2, at: '2026-12-12T10:01:00.000Z' });
    for (let index = 0; index < MAX_RECORDINGS; index += 1) recorder.add('GET', `/n${String(index)}`, response(200), new Date());
    expect(recorder.list()).toHaveLength(MAX_RECORDINGS);
    expect(recorder.list().some((recording) => recording.path === '/a')).toBe(false);
  });
});

describe('proxy recordings: a served backend', () => {
  it('records nothing while "record" is off', async () => {
    const { url, admin } = await backendWith(false);
    expect((await fetch(`${url}/api/orders`)).status).toBe(200);
    expect(await admin('GET', '/proxy/recordings').then((r) => r.json())).toEqual({ recording: false, recordings: [] });
  });

  it('records proxied responses without secret headers or values, and never a mocked one', async () => {
    const { url, admin } = await backendWith(true);
    await fetch(`${url}/api/orders`);
    await fetch(`${url}/api/orders`);
    await fetch(`${url}/api/orders?fail=1`);
    await fetch(`${url}/api/login`, { method: 'POST', body: '{"password":"x"}' });
    await fetch(`${url}/api/hello`, { method: 'POST' });
    await fetch(`${url}/api/page`);
    const list = (await admin('GET', '/proxy/recordings').then((r) => r.json())) as ProxyRecordingList;
    expect(list.recording).toBe(true);
    expect(list.recordings.map((recording) => [recording.key, recording.count])).toEqual([
      ['POST /api/login 201', 1],
      ['GET /api/orders 200', 2],
      ['GET /api/orders 500', 1],
      ['GET /api/page 200', 1],
    ]);
    const orders = list.recordings.find((recording) => recording.key === 'GET /api/orders 200');
    expect(orders).toMatchObject({ headers: { 'x-total-count': '1' }, body: [{ id: 1, note: 'use \\{{name}}' }] });
    expect(orders?.droppedHeaders).toEqual(expect.arrayContaining(['etag', 'set-cookie', 'x-api-key', 'content-type']));
    expect(list.recordings.find((recording) => recording.key === 'POST /api/login 201')?.body).toEqual({ token: '[REDACTED]', user: { name: 'Ann' } });
    expect(list.recordings.find((recording) => recording.key === 'GET /api/page 200')?.problem).toContain('not JSON');
  });

  it('turns recordings into endpoints and scenarios, then the routes are mocked instead of proxied', async () => {
    const { url, dir, admin } = await backendWith(true);
    await fetch(`${url}/api/orders?fail=1`);
    await fetch(`${url}/api/orders`);
    await fetch(`${url}/api/hello`, { method: 'GET' });
    await fetch(`${url}/api/page`);
    const applied = await admin('POST', '/proxy/recordings/apply', {});
    expect(applied.status).toBe(200);
    const result = (await applied.json()) as ProxyApplyResult;
    expect(result.created).toEqual([
      { id: 'get.hello', method: 'GET', path: '/hello', status: 404 },
      { id: 'get.orders', method: 'GET', path: '/orders', status: 200 },
    ]);
    expect(result.scenarios).toEqual([{ endpointId: 'get.orders', name: 'status500', status: 500 }]);
    expect(result.skipped).toEqual([{ key: 'GET /api/page 200', reason: expect.stringContaining('not JSON') as string }]);

    const saved = JSON.parse(readFileSync(join(dir, 'backend.json'), 'utf8')) as { endpoints: Record<string, unknown>[] };
    expect(saved.endpoints.find((endpoint) => endpoint.id === 'get.orders')).toMatchObject({
      type: 'static',
      method: 'GET',
      path: '/orders',
      status: 200,
      headers: { 'x-total-count': '1' },
      body: [{ id: 1, note: 'use \\{{name}}' }],
      scenarios: { status500: { status: 500, body: { error: 'down' } } },
    });

    // Mocked now: the answer comes from backend.json, and `{{` is sent as written.
    const mocked = await fetch(`${url}/api/orders`, { headers: { 'x-tempo-scenario': 'status500' } });
    expect(mocked.status).toBe(500);
    expect(await (await fetch(`${url}/api/orders`)).json()).toEqual([{ id: 1, note: 'use {{name}}' }]);
    const left = (await admin('GET', '/proxy/recordings').then((r) => r.json())) as ProxyRecordingList;
    expect(left.recordings.map((recording) => recording.key)).toEqual(['GET /api/page 200']);
  });

  it('adds scenarios to a static endpoint that answers the path, and skips a path another kind of endpoint answers', async () => {
    const { url, dir, admin, backend } = await backendWith(true);
    await fetch(`${url}/api/orders`);
    await fetch(`${url}/api/orders?fail=1`);
    await fetch(`${url}/api/items/7`);
    await backend.manager.edit((draft) => {
      const endpoints = (draft.endpoints ??= []) as Record<string, unknown>[];
      endpoints.push(
        { id: 'orders', type: 'static', method: 'GET', path: '/orders', body: [], scenarios: { status500: { status: 500 } } },
        { id: 'item', type: 'crud', collection: 'items', action: 'get', method: 'GET', path: '/items/:id' },
      );
    });
    const applied = (await admin('POST', '/proxy/recordings/apply').then((r) => r.json())) as ProxyApplyResult;
    expect(applied.created).toEqual([]);
    expect(applied.scenarios).toEqual([
      { endpointId: 'orders', name: 'status200', status: 200 },
      { endpointId: 'orders', name: 'status500-2', status: 500 },
    ]);
    expect(applied.skipped).toEqual([{ key: 'GET /api/items/7 204', reason: expect.stringContaining('A crud endpoint (item)') as string }]);
    const saved = JSON.parse(readFileSync(join(dir, 'backend.json'), 'utf8')) as { endpoints: { id: string; scenarios?: Record<string, unknown> }[] };
    expect(Object.keys(saved.endpoints.find((endpoint) => endpoint.id === 'orders')?.scenarios ?? {})).toEqual(['status500', 'status200', 'status500-2']);
  });

  it('picks recordings by key, refuses unknown keys, skips paths outside the base path, and clears', async () => {
    const { url, admin } = await backendWith(true);
    await fetch(`${url}/api/orders`);
    await fetch(`${url}/outside`);
    expect((await admin('POST', '/proxy/recordings/apply', { keys: ['GET /nope 200'] })).status).toBe(400);
    expect((await admin('POST', '/proxy/recordings/apply', { other: 1 })).status).toBe(400);
    const outside = (await admin('POST', '/proxy/recordings/apply', { keys: ['GET /outside 200'] }).then((r) => r.json())) as ProxyApplyResult;
    expect(outside.created).toEqual([]);
    expect(outside.skipped[0]?.reason).toContain('outside the base path /api');
    const cleared = (await admin('DELETE', '/proxy/recordings').then((r) => r.json())) as ProxyRecordingList;
    expect(cleared.recordings).toEqual([]);
    expect((await admin('POST', '/proxy/recordings/apply', {})).status).toBe(400);
  });
});
