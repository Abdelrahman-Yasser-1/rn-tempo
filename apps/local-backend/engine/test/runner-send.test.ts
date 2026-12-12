import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { crudEndpoints } from '../src/folder.ts';
import { bodyEncoding, clampTimeout, encodeBody, RunnerSendError, resolveVariables, sendOverNetwork } from '../src/runner/send.ts';
import type { RunnerRequest, RunnerResponse, RunnerSend } from '../src/runner/request.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll } from './helpers.ts';

let target: Server;
let base = '';

beforeAll(async () => {
  target = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://x');
      const port = (target.address() as AddressInfo).port;
      if (url.pathname === '/echo') {
        res.setHeader('content-type', 'application/json');
        res.setHeader('set-cookie', ['a=1', 'b=2']);
        res.end(JSON.stringify({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') }));
      } else if (url.pathname === '/see-other') {
        res.writeHead(303, { location: '/echo?from=303' }).end();
      } else if (url.pathname === '/temporary') {
        res.writeHead(307, { location: '/echo' }).end();
      } else if (url.pathname === '/elsewhere') {
        res.writeHead(302, { location: `http://localhost:${String(port)}/echo` }).end();
      } else if (url.pathname === '/loop') {
        res.writeHead(302, { location: '/loop' }).end();
      } else if (url.pathname === '/gzip') {
        res.writeHead(200, { 'content-type': 'text/plain', 'content-encoding': 'gzip' }).end(gzipSync('hello gzip, hello gzip, hello gzip'));
      } else if (url.pathname === '/bytes') {
        res.writeHead(200, { 'content-type': 'application/octet-stream' }).end(Buffer.from([0, 1, 2, 255]));
      } else if (url.pathname === '/slow') {
        // never answers
      } else res.writeHead(404, 'Nope').end('missing');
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

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

type Sender = (body: RunnerSend | Record<string, unknown>) => Promise<{ status: number; json: RunnerResponse & { detail?: string } }>;

async function sender(options: Parameters<typeof serve>[1] = {}): Promise<Sender> {
  const { backend } = await serve(todos(), options);
  return async (body) => {
    const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/runner/send`, { method: 'POST', headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, json: (await response.json()) as RunnerResponse & { detail?: string } };
  };
}

const get = (url: string, headers: RunnerRequest['headers'] = []): RunnerRequest => ({ method: 'GET', url, headers });

describe('request runner send: preparing', () => {
  it('fills in {{variables}} and lists the ones without a value', () => {
    const request: RunnerRequest = { method: 'POST', url: '{{baseUrl}}/orders', headers: [{ name: 'Authorization', value: 'Bearer {{ token }}' }], body: { kind: 'json', text: '{"user":"{{user}}"}' } };
    expect(resolveVariables(request, { baseUrl: 'https://x.test', token: 't1', user: 'ann' }).request).toEqual({
      method: 'POST',
      url: 'https://x.test/orders',
      headers: [{ name: 'Authorization', value: 'Bearer t1' }],
      body: { kind: 'json', text: '{"user":"ann"}' },
    });
    expect(resolveVariables(request, { baseUrl: 'https://x.test' }).missing).toEqual(['token', 'user']);
  });

  it('encodes bodies: JSON gets a content type, a form becomes multipart, a file field is refused', () => {
    expect(encodeBody({ method: 'POST', url: 'https://x.test', headers: [], body: { kind: 'json', text: '{}' } }).headers).toEqual([{ name: 'Content-Type', value: 'application/json' }]);
    expect(encodeBody({ method: 'POST', url: 'https://x.test', headers: [{ name: 'content-type', value: 'application/vnd.api+json' }], body: { kind: 'json', text: '{}' } }).headers).toHaveLength(1);
    const form = encodeBody({ method: 'POST', url: 'https://x.test', headers: [{ name: 'Content-Type', value: 'text/plain' }], body: { kind: 'form', fields: [{ name: 'title', value: 'Lamp' }] } });
    const type = form.headers.find((header) => header.name === 'Content-Type')?.value ?? '';
    expect(form.headers).toHaveLength(1);
    const boundary = /boundary=(.+)$/.exec(type)?.[1] ?? '';
    expect(form.bytes?.toString()).toBe(`--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nLamp\r\n--${boundary}--\r\n`);
    expect(() => encodeBody({ method: 'POST', url: 'https://x.test', headers: [], body: { kind: 'form', fields: [{ name: 'photo', file: '/tmp/a.png' }] } })).toThrow(RunnerSendError);
  });

  it('tells text from bytes and clamps the time limit', () => {
    expect(bodyEncoding(Buffer.from('{"a":1}'), 'application/json')).toBe('utf8');
    expect(bodyEncoding(Buffer.from('héllo'), undefined)).toBe('utf8');
    expect(bodyEncoding(Buffer.from([0, 1, 255]), undefined)).toBe('base64');
    expect(bodyEncoding(Buffer.from([0xc3, 0x28]), 'application/octet-stream')).toBe('base64');
    expect(clampTimeout(undefined)).toBe(30_000);
    expect(clampTimeout(10_000_000)).toBe(300_000);
  });
});

describe('request runner send: local engine', () => {
  it('sends a request and returns status, headers, body and timing', async () => {
    const send = await sender();
    const { status, json } = await send({
      request: { method: 'POST', url: '{{base}}/echo?x=1', headers: [{ name: 'X-Trace', value: '{{trace}}' }, { name: 'Cookie', value: 'a=1' }, { name: 'Cookie', value: 'b=2' }], body: { kind: 'json', text: '{"title":"Milk"}' } },
      variables: { base, trace: 'abc' },
    });
    expect(status).toBe(200);
    expect(json).toMatchObject({ url: `${base}/echo?x=1`, status: 200, statusText: 'OK', encoding: 'utf8', truncated: false, redirects: [], via: 'network' });
    const echoed = JSON.parse(json.body) as { method: string; headers: Record<string, string>; body: string };
    expect(echoed.method).toBe('POST');
    expect(echoed.body).toBe('{"title":"Milk"}');
    expect(echoed.headers).toMatchObject({ 'x-trace': 'abc', cookie: 'a=1; b=2', 'content-type': 'application/json' });
    expect(json.headers.filter((header) => header.name.toLowerCase() === 'set-cookie').map((header) => header.value)).toEqual(['a=1', 'b=2']);
    expect(json.size).toBe(Buffer.byteLength(json.body));
    expect(json.timing.totalMs).toBeGreaterThanOrEqual(0);
    expect(json.timing.connectMs).toBeGreaterThanOrEqual(0);
    expect(json.timing.dnsMs).toBeUndefined();
    expect(json.timing.tlsMs).toBeUndefined();
  });

  it('follows redirects as browsers do, or not when asked', async () => {
    const send = await sender();
    const seeOther = (await send({ request: { method: 'POST', url: `${base}/see-other`, headers: [], body: { kind: 'text', text: 'x' } } })).json;
    expect(seeOther.redirects).toEqual([{ status: 303, url: `${base}/echo?from=303` }]);
    expect(JSON.parse(seeOther.body)).toMatchObject({ method: 'GET', body: '' });
    const temporary = (await send({ request: { method: 'PUT', url: `${base}/temporary`, headers: [], body: { kind: 'text', text: 'keep' } } })).json;
    expect(JSON.parse(temporary.body)).toMatchObject({ method: 'PUT', body: 'keep' });
    const elsewhere = (await send({ request: get(`${base}/elsewhere`, [{ name: 'Authorization', value: 'Bearer t1' }, { name: 'X-Keep', value: '1' }]) })).json;
    const headers = (JSON.parse(elsewhere.body) as { headers: Record<string, string> }).headers;
    expect(headers.authorization).toBeUndefined();
    expect(headers['x-keep']).toBe('1');
    const manual = (await send({ request: get(`${base}/see-other`), settings: { followRedirects: false } })).json;
    expect(manual).toMatchObject({ status: 303, redirects: [] });
    expect(manual.headers.find((header) => header.name.toLowerCase() === 'location')?.value).toBe('/echo?from=303');
    const loop = await send({ request: get(`${base}/loop`) });
    expect(loop.status).toBe(502);
    expect(loop.json.detail).toBe('More than 10 redirects.');
  });

  it('unpacks compressed bodies and returns other bytes as base64', async () => {
    const send = await sender();
    const gzip = (await send({ request: get(`${base}/gzip`) })).json;
    expect(gzip.body).toBe('hello gzip, hello gzip, hello gzip');
    expect(gzip.size).toBe(gzipSync('hello gzip, hello gzip, hello gzip').length);
    const bytes = (await send({ request: get(`${base}/bytes`) })).json;
    expect(bytes).toMatchObject({ encoding: 'base64', body: Buffer.from([0, 1, 2, 255]).toString('base64'), size: 4 });
    expect((await send({ request: get(`${base}/nothing`) })).json).toMatchObject({ status: 404, statusText: 'Nope', body: 'missing' });
  });

  it('says why a request could not be sent or answered', async () => {
    const send = await sender();
    expect((await send({ request: get('{{base}}/echo') })).json.detail).toBe('No value for {{base}}.');
    expect((await send({ request: get('ftp://x.test/a') })).status).toBe(400);
    expect((await send({ request: get('not a url') })).json.detail).toBe('That is not a valid URL.');
    expect((await send({ request: get(base), settings: { timeoutMs: -1 } })).status).toBe(400);
    expect((await send({})).status).toBe(400);
    const slow = await send({ request: get(`${base}/slow`), settings: { timeoutMs: 300 } });
    expect(slow.status).toBe(502);
    expect(slow.json.detail).toBe('No response within 0 seconds.');
    const closed = await send({ request: get('http://127.0.0.1:1/') });
    expect(closed.status).toBe(502);
    expect(closed.json.detail).toBe('127.0.0.1:1 refused the connection. Is the server running?');
  });

  it("keeps to the engine's outbound rules", async () => {
    const send = await sender({ importUrls: { allowPrivate: false } });
    const refused = await send({ request: get(`${base}/echo`) });
    expect(refused.status).toBe(400);
    expect(refused.json.detail).toMatch(/https: addresses only|private network/);
  });
});

describe('request runner send: host addresses', () => {
  it('tries the next address of a host when nothing listens at the first, as browsers do', async () => {
    const port = (target.address() as AddressInfo).port;
    // The test server listens on 127.0.0.1 only, so ::1 refuses (or is unreachable without IPv6), like "localhost" on many machines.
    const policy = { allowPrivate: true, requireHttps: false, resolve: () => Promise.resolve(['::1', '127.0.0.1']) };
    const response = await sendOverNetwork(get(`http://both.test:${String(port)}/echo`), {}, policy);
    expect(response.status).toBe(200);
    expect((JSON.parse(response.body) as { headers: Record<string, string> }).headers.host).toBe(`both.test:${String(port)}`);
    const nowhere = { ...policy, resolve: () => Promise.resolve(['::1']) };
    await expect(sendOverNetwork(get('http://nowhere.test:1/'), {}, nowhere)).rejects.toThrow(/nowhere\.test:1/);
  });
});

describe('request runner send: team server', () => {
  it("answers only this backend's own API, in process", async () => {
    const send = await sender({ mounted: { prefix: '/b/todo' } });
    const created = await send({ request: { method: 'POST', url: 'https://team.example/b/todo/todos', headers: [], body: { kind: 'json', text: '{"title":"Milk"}' } } });
    expect(created.status).toBe(200);
    expect(created.json).toMatchObject({ status: 201, via: 'in-process', encoding: 'utf8' });
    expect(JSON.parse(created.json.body)).toMatchObject({ title: 'Milk' });
    const listed = (await send({ request: get('/b/todo/todos?limit=5') })).json;
    expect(listed.status).toBe(200);

    for (const url of [base, 'https://team.example/todos', 'https://team.example/b/other/todos', 'https://team.example/b/todo/__admin/info', 'https://team.example/b/todo/a/../__admin']) {
      const refused = await send({ request: get(url) });
      expect(refused.status, url).toBe(400);
      expect(refused.json.detail, url).toBe("On a team server the runner sends only to this backend's own API: a URL whose path starts with /b/todo/.");
    }
  });
});
