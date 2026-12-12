import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { forwardToTarget, proxyUrl } from '../src/proxy.ts';
import { settingsChanged } from '../src/roles.ts';
import { BackendSchema, type BackendInput } from '../src/schema.ts';
import type { RequestCtx } from '../src/http.ts';

import { serve, stopAll } from './helpers.ts';

let target: Server;
let base = '';

interface Echo {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}

beforeAll(async () => {
  target = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://x');
      if (url.pathname.endsWith('/gzip')) {
        res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }).end(gzipSync(JSON.stringify({ packed: true })));
      } else if (url.pathname.endsWith('/moved')) {
        res.writeHead(302, { location: `${base}/real/v2/landing?from=moved` }).end();
      } else if (url.pathname.endsWith('/away')) {
        res.writeHead(302, { location: 'https://elsewhere.test/page' }).end();
      } else if (url.pathname.endsWith('/missing')) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('not on the real API');
      } else if (url.pathname.endsWith('/slow')) {
        // never answers
      } else {
        res.writeHead(201, {
          'content-type': 'application/json',
          'set-cookie': ['a=1', 'b=2'],
          'access-control-allow-origin': 'https://real.example',
          'x-real': 'yes',
        });
        res.end(JSON.stringify({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks).toString('utf8') } satisfies Echo));
      }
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

const definition = (proxy?: BackendInput['proxy']): BackendInput => ({
  name: 'shop',
  basePath: '/api',
  cors: { origins: '*' },
  endpoints: [{ id: 'hello', type: 'static', method: 'GET', path: '/hello', body: { mocked: true } }],
  ...(proxy === undefined ? {} : { proxy }),
});

describe('proxy mode: unit', () => {
  it('adds the whole path and query to the target, after its own path', () => {
    expect(proxyUrl('https://api.test', '/api/items?page=2')).toBe('https://api.test/api/items?page=2');
    expect(proxyUrl('https://api.test/v2/', '/items')).toBe('https://api.test/v2/items');
  });

  it('refuses a target with a query, a user name or another scheme, and fills in the defaults', () => {
    for (const target of ['https://api.test?x=1', 'https://me:pw@api.test', 'ftp://api.test', 'not a url', 'https://api.test/#top']) {
      expect(BackendSchema.safeParse({ name: 'x', proxy: { target } }).success).toBe(false);
    }
    expect(BackendSchema.parse({ name: 'x', proxy: { target: 'https://api.test' } }).proxy).toEqual({ target: 'https://api.test', enabled: true, timeoutMs: 30_000, record: false, acceptAnyCertificate: false });
  });

  it('counts the proxy as a setting, so only an admin changes it', () => {
    expect(settingsChanged({ name: 'x' }, { name: 'x', proxy: { target: 'https://api.test' } })).toBe(true);
  });

  it('follows the outbound rules of a team server: no private address', async () => {
    const ctx: RequestCtx = { method: 'GET', path: '/x', url: '/x', query: new URLSearchParams(), headers: {}, bodyText: '' };
    const proxy = BackendSchema.parse({ name: 'x', proxy: { target: base } }).proxy;
    if (proxy === undefined) throw new Error('no proxy');
    const { reply } = await forwardToTarget(ctx, proxy, { allowPrivate: false, requireHttps: true }, false);
    expect(reply.status).toBe(502);
    expect(reply.proxied).toBe(true);
    expect(JSON.stringify(reply.body)).toContain('https:');
  });
});

describe('proxy mode: a served backend', () => {
  it('keeps mocked routes and sends the rest to the target with the path, query, body and headers', async () => {
    const { url, backend } = await serve(definition({ target: `${base}/real/v2` }));
    const mocked = await fetch(`${url}/api/hello`);
    expect(await mocked.json()).toEqual({ mocked: true });

    const response = await fetch(`${url}/api/orders?page=2`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer t1', 'x-tempo-scenario': 'serverError', origin: 'http://localhost:5173' },
      body: '{"item":"lamp"}',
    });
    expect(response.status).toBe(201);
    expect(response.headers.get('x-real')).toBe('yes');
    expect(response.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
    // CORS comes from this backend's settings, not the real API's.
    expect(response.headers.get('access-control-allow-origin')).not.toBe('https://real.example');
    const echoed = (await response.json()) as Echo;
    expect(echoed).toMatchObject({ method: 'POST', url: '/real/v2/api/orders?page=2', body: '{"item":"lamp"}' });
    expect(echoed.headers).toMatchObject({ authorization: 'Bearer t1', 'content-type': 'application/json', 'x-tempo-proxied': '1', host: new URL(base).host });
    expect(echoed.headers['x-tempo-scenario']).toBeUndefined();

    const entries = backend.engine.requests.snapshot();
    expect(entries.map((entry) => [entry.status, entry.proxied])).toEqual([
      [200, undefined],
      [201, true],
    ]);
    expect(entries[1]?.res.body).toMatchObject({ method: 'POST' });
  });

  it('sends a method that a mocked path does not have, and passes the target\'s status through', async () => {
    const { url } = await serve(definition({ target: base }));
    const deleted = await fetch(`${url}/api/hello`, { method: 'DELETE' });
    expect(deleted.status).toBe(201);
    expect(((await deleted.json()) as Echo).method).toBe('DELETE');
    const missing = await fetch(`${url}/api/missing`);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe('not on the real API');
  });

  it('unpacks a compressed response and keeps redirects on this backend when they point at the target', async () => {
    const { url } = await serve(definition({ target: `${base}/real/v2` }));
    const packed = await fetch(`${url}/api/gzip`);
    expect(packed.headers.get('content-encoding')).toBeNull();
    expect(await packed.json()).toEqual({ packed: true });
    const moved = await fetch(`${url}/api/moved`, { redirect: 'manual' });
    expect(moved.status).toBe(302);
    expect(moved.headers.get('location')).toBe('/landing?from=moved');
    const away = await fetch(`${url}/api/away`, { redirect: 'manual' });
    expect(away.headers.get('location')).toBe('https://elsewhere.test/page');
  });

  it('answers 404 as before when the proxy is off or not set, and Settings turns it on', async () => {
    const { url, backend } = await serve(definition({ target: base, enabled: false }));
    expect((await fetch(`${url}/api/orders`)).status).toBe(404);
    const admin = (method: string, body?: unknown): Promise<Response> =>
      fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/settings/proxy`, {
        method,
        headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    expect(await (await admin('GET')).json()).toEqual({ proxy: { target: base, enabled: false } });
    expect((await admin('PUT', { proxy: { target: base } })).status).toBe(200);
    expect((await fetch(`${url}/api/orders`)).status).toBe(201);
    expect((await admin('PUT', {})).status).toBe(200);
    expect((await fetch(`${url}/api/orders`)).status).toBe(404);
    expect((await admin('PUT', { proxy: { target: 'https://api.test?x=1' } })).status).toBe(400);
  });

  it('stops a loop when the target is this backend, and reports an unreachable or slow target', async () => {
    const { url, backend } = await serve(definition());
    await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/settings/proxy`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ proxy: { target: url, timeoutMs: 1000 } }),
    });
    const loop = await fetch(`${url}/api/orders`);
    expect(loop.status).toBe(508);
    expect(((await loop.json()) as { detail: string }).detail).toContain('own proxy');

    const closed = await serve(definition({ target: 'http://127.0.0.1:1' }));
    const refused = await fetch(`${closed.url}/api/orders`);
    expect(refused.status).toBe(502);
    expect(((await refused.json()) as { detail: string }).detail).toContain('127.0.0.1:1');

    const slow = await serve(definition({ target: base, timeoutMs: 1000 }));
    expect((await fetch(`${slow.url}/api/slow`)).status).toBe(504);
  });
});
