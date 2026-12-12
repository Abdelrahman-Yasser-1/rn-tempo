import { chmodSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { ADMIN_ROLE_TABLE, decide } from '../src/roles.ts';
import { CloudflaredProvider, findCloudflared, NOT_INSTALLED } from '../src/share/cloudflared.ts';
import { isSharedPath } from '../src/share/gate.ts';
import type { ProviderStatus, ShareProvider, ShareTunnel } from '../src/share/provider.ts';
import type { RequestEntry, ShareStatus } from '../src/shared/admin-api.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const PUBLIC_URL = 'https://quiet-river-1234.trycloudflare.com';

/** A stand-in provider: it reports the local address the tunnel would point at, so tests call it directly. */
class FakeProvider implements ShareProvider {
  readonly name = 'fake';
  origin = '';
  stopped = 0;
  available: ProviderStatus = { available: true };
  private closeTunnel: (reason: string) => void = () => undefined;

  status(): Promise<ProviderStatus> {
    return Promise.resolve(this.available);
  }

  start(origin: string): Promise<ShareTunnel> {
    this.origin = origin;
    const closed = new Promise<string>((resolve) => {
      this.closeTunnel = resolve;
    });
    return Promise.resolve({
      publicUrl: PUBLIC_URL,
      closed,
      stop: () => {
        this.stopped += 1;
        return Promise.resolve();
      },
    });
  }

  /** The tunnel ends by itself, as when `cloudflared` quits. */
  dropTunnel(): void {
    this.closeTunnel('gone');
  }
}

const definition = {
  name: 'shared',
  endpoints: [
    { id: 'ping', type: 'static' as const, method: 'GET' as const, path: '/ping', body: { pong: true } },
    { id: 'echo', type: 'static' as const, method: 'POST' as const, path: '/echo', status: 201, body: { ok: true } },
  ],
};

async function setup(options: { now?: () => Date } = {}): Promise<{ provider: FakeProvider; admin: (method: string, body?: unknown) => Promise<Response>; url: string; logs: () => Promise<RequestEntry[]> }> {
  const provider = new FakeProvider();
  const { backend, url } = await serve(definition, { shareProvider: provider, ...(options.now === undefined ? {} : { now: options.now }) });
  const base = `http://127.0.0.1:${String(backend.admin.port)}/__admin`;
  const headers = { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' };
  const admin = (method: string, body?: unknown): Promise<Response> => fetch(`${base}/share`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const logs = async (): Promise<RequestEntry[]> => (await (await fetch(`${base}/requests`, { headers })).json()) as RequestEntry[];
  return { provider, admin, url, logs };
}

async function start(admin: (method: string, body?: unknown) => Promise<Response>, body: unknown = {}): Promise<ShareStatus> {
  const response = await admin('POST', body);
  expect(response.status).toBe(201);
  return (await response.json()) as ShareStatus;
}

describe('T17.I2 and T17.I4 share links', () => {
  it('AC-1: the admin API, the MCP endpoint and other internal paths are never reachable through a share', async () => {
    const { provider, admin } = await setup();
    const status = await start(admin, { visibility: 'public' });
    expect(status.share?.url).toBe(PUBLIC_URL);
    for (const path of ['/__admin/info', '/__admin', '/__ADMIN/info', '/%5F%5Fadmin/info', '/mcp', '/MCP/tools', '/__ca.pem', '/__events']) {
      expect((await fetch(`${provider.origin}${path}`)).status, path).toBe(404);
    }
    expect((await fetch(`${provider.origin}/__health`)).status).toBe(200);
    expect((await fetch(`${provider.origin}/__docs/openapi.json`)).status).toBe(200);
    expect((await fetch(`${provider.origin}/ping`)).status).toBe(200);
    expect(isSharedPath('/%E0%A4%A')).toBe(false);
  });

  it('AC-2: a private link rejects a missing or wrong key, takes the key as a header or once as ?key=, then keeps it in a cookie', async () => {
    const { provider, admin, logs } = await setup();
    const status = await start(admin);
    const share = status.share;
    expect(share?.visibility).toBe('private');
    expect(share?.key).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(share?.link).toBe(`${PUBLIC_URL}/?key=${share?.key ?? ''}`);
    const key = share?.key ?? '';

    expect((await fetch(`${provider.origin}/ping`)).status).toBe(401);
    expect((await fetch(`${provider.origin}/ping`, { headers: { 'x-tempo-share-key': 'wrong' } })).status).toBe(401);
    expect((await fetch(`${provider.origin}/ping?key=wrong`)).status).toBe(401);
    expect((await fetch(`${provider.origin}/ping`, { headers: { cookie: 'tempo_share=wrong' } })).status).toBe(401);

    expect((await fetch(`${provider.origin}/ping`, { headers: { 'x-tempo-share-key': key } })).status).toBe(200);
    const first = await fetch(`${provider.origin}/ping?key=${key}&page=2`);
    expect(first.status).toBe(200);
    const cookie = first.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`tempo_share=${key}`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect((await fetch(`${provider.origin}/ping`, { headers: { cookie: `theme=dark; tempo_share=${key}` } })).status).toBe(200);

    // The key never reaches the request log: not in the URL, not in a header, not in the cookie.
    const entries = await logs();
    const text = JSON.stringify(entries);
    expect(text).not.toContain(key);
    expect(entries.some((entry) => entry.url === '/ping?page=2')).toBe(true);
  });

  it('AC-3: expiry takes effect at once, and the share stops itself', async () => {
    let now = new Date('2026-12-12T10:00:00Z');
    const { provider, admin } = await setup({ now: () => now });
    const status = await start(admin, { visibility: 'public', expiry: '1h' });
    expect(status.share?.expiresAt).toBe('2026-12-12T11:00:00.000Z');
    expect((await fetch(`${provider.origin}/ping`)).status).toBe(200);
    now = new Date('2026-12-12T11:00:00Z');
    const expired = await fetch(`${provider.origin}/ping`);
    expect(expired.status).toBe(410);
    expect(((await expired.json()) as { detail: string }).detail).toBe('This share link has expired.');
    const after = (await (await admin('GET')).json()) as ShareStatus;
    expect(after.share).toBeNull();
    expect(after.lastEnded?.reason).toBe('expired');
    expect(provider.stopped).toBe(1);
  });

  it('AC-4: revoke takes effect at once and closes the tunnel', async () => {
    const { provider, admin } = await setup();
    await start(admin, { visibility: 'public', expiry: 'never' });
    expect((await fetch(`${provider.origin}/ping`)).status).toBe(200);
    const revoked = await admin('DELETE');
    expect(revoked.status).toBe(200);
    expect(((await revoked.json()) as ShareStatus).lastEnded?.reason).toBe('revoked');
    expect(provider.stopped).toBe(1);
    await expect(fetch(`${provider.origin}/ping`)).rejects.toThrow();
    expect((await admin('DELETE')).status).toBe(404);
  });

  it('AC-5: read-only mode lets GET and HEAD through and blocks writes', async () => {
    const { provider, admin } = await setup();
    await start(admin, { visibility: 'public', readOnly: true });
    expect((await fetch(`${provider.origin}/ping`)).status).toBe(200);
    expect((await fetch(`${provider.origin}/ping`, { method: 'HEAD' })).status).toBe(200);
    const write = await fetch(`${provider.origin}/echo`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
    expect(write.status).toBe(405);
    expect(write.headers.get('allow')).toBe('GET, HEAD');
    for (const method of ['PUT', 'PATCH', 'DELETE']) expect((await fetch(`${provider.origin}/echo`, { method })).status).toBe(405);
  });

  it('AC-6: requests through the link are marked shared in the request log; requests on the port are not', async () => {
    const { provider, admin, url, logs } = await setup();
    await start(admin, { visibility: 'public' });
    await fetch(`${provider.origin}/echo`, { method: 'POST' });
    await fetch(`${url}/ping`);
    const entries = await logs();
    expect(entries.find((entry) => entry.url === '/echo')?.source).toBe('shared');
    expect(entries.find((entry) => entry.url === '/ping')?.source).toBeUndefined();
  });

  it('AC-7: the link has its own rate limit per minute', async () => {
    const { provider, admin } = await setup();
    const status = await start(admin, { visibility: 'public', rateLimitPerMinute: 2 });
    expect(status.share?.rateLimitPerMinute).toBe(2);
    expect((await fetch(`${provider.origin}/ping`)).status).toBe(200);
    expect((await fetch(`${provider.origin}/ping`)).status).toBe(200);
    const limited = await fetch(`${provider.origin}/ping`);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('AC-8: a public link needs no key and comes with a warning; a team link needs the team relay', async () => {
    const { admin } = await setup();
    expect((await admin('POST', { visibility: 'team' })).status).toBe(400);
    const status = await start(admin, { visibility: 'public' });
    expect(status.share?.key).toBeNull();
    expect(status.share?.link).toBe(PUBLIC_URL);
    expect(status.share?.warning).toMatch(/Anyone/);
  });

  it('AC-9: CORS allows the link\'s own origin, also on the gate\'s refusals', async () => {
    const { provider, admin } = await setup();
    await start(admin);
    const preflight = await fetch(`${provider.origin}/echo`, { method: 'OPTIONS', headers: { origin: PUBLIC_URL, 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-tempo-share-key' } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(PUBLIC_URL);
    expect(preflight.headers.get('access-control-allow-headers')).toContain('x-tempo-share-key');
    const refused = await fetch(`${provider.origin}/ping`, { headers: { origin: PUBLIC_URL } });
    expect(refused.status).toBe(401);
    expect(refused.headers.get('access-control-allow-origin')).toBe(PUBLIC_URL);
    const other = await fetch(`${provider.origin}/ping`, { headers: { origin: 'https://elsewhere.example' } });
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('AC-10: only the owner manages the link, with the admin token', async () => {
    const { admin } = await setup();
    for (const route of ['GET /share', 'POST /share', 'DELETE /share']) {
      expect(ADMIN_ROLE_TABLE[route]).toBe('owner');
      const actor = { kind: 'account' as const, id: '1', label: 'member' };
      for (const role of ['viewer', 'editor', 'admin'] as const) expect(decide({ actor, role }, route).ok).toBe(false);
    }
    expect((await admin('GET')).status).toBe(200);
  });

  it('AC-11: one link at a time; settings are checked; a missing provider says why', async () => {
    const { provider, admin } = await setup();
    expect((await admin('POST', { expiry: '2h' })).status).toBe(400);
    expect((await admin('POST', { rateLimitPerMinute: 0 })).status).toBe(400);
    expect((await admin('POST', { extra: true })).status).toBe(400);
    provider.available = { available: false, reason: NOT_INSTALLED };
    const missing = await admin('POST', {});
    expect(missing.status).toBe(503);
    expect(((await missing.json()) as { detail: string }).detail).toBe(NOT_INSTALLED);
    const status = (await (await admin('GET')).json()) as ShareStatus;
    expect(status.provider).toEqual({ name: 'fake', available: false, reason: NOT_INSTALLED });
    provider.available = { available: true };
    await start(admin);
    expect((await admin('POST', {})).status).toBe(409);
  });

  it('AC-12: the link stops when its tunnel ends by itself, and when the backend stops', async () => {
    const first = await setup();
    await start(first.admin, { visibility: 'public' });
    first.provider.dropTunnel();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const status = (await (await first.admin('GET')).json()) as ShareStatus;
    expect(status.share).toBeNull();
    expect(status.lastEnded?.reason).toBe('tunnel-closed');

    const provider = new FakeProvider();
    const { backend } = await serve(definition, { shareProvider: provider });
    await backend.shares.start({ visibility: 'public', expiry: 'never', readOnly: false, rateLimitPerMinute: 10 });
    await backend.stop();
    expect(provider.stopped).toBe(1);
  });

  // The sample handshake nonce from RFC 6455, built at runtime so it is not a literal.
  const SAMPLE_WS_KEY = Buffer.from('the sample nonce').toString('base64');
  it('AC-13: a share carries HTTP requests only, never a WebSocket upgrade', async () => {
    const { provider, admin } = await setup();
    await start(admin, { visibility: 'public' });
    const status = await new Promise<number>((resolve, reject) => {
      const req = httpRequest(`${provider.origin}/ping`, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': SAMPLE_WS_KEY } });
      req.on('response', (res) => resolve(res.statusCode ?? 0));
      req.on('upgrade', () => reject(new Error('upgraded')));
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });
});

describe('T17.I1 the cloudflared provider', () => {
  /** A stand-in `cloudflared` that prints what a quick tunnel prints, then waits. */
  function fakeCloudflared(script: string): string {
    const dir = tempDir();
    const file = join(dir, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
    writeFileSync(file, `#!${process.execPath}\n${script}\n`);
    chmodSync(file, 0o755);
    return dir;
  }

  it.skipIf(process.platform === 'win32')('AC-14: finds cloudflared on the PATH, reads the public address and stops the program', async () => {
    const dir = fakeCloudflared(
      [
        "const args = process.argv.slice(2).join(' ');",
        "if (args !== 'tunnel --no-autoupdate --url http://127.0.0.1:4321') { process.stderr.write('bad args ' + args); process.exit(3); }",
        "process.stderr.write('INF Requesting new quick Tunnel on trycloudflare.com...\\n');",
        "setTimeout(() => process.stderr.write('INF |  https://calm-lake-42.trycloudflare.com  |\\n'), 20);",
        'setInterval(() => undefined, 1000);',
      ].join('\n'),
    );
    expect(findCloudflared(dir)).toBe(join(dir, 'cloudflared'));
    const provider = new CloudflaredProvider({ path: dir });
    expect(await provider.status()).toEqual({ available: true });
    const tunnel = await provider.start('http://127.0.0.1:4321');
    expect(tunnel.publicUrl).toBe('https://calm-lake-42.trycloudflare.com');
    await tunnel.stop();
    await tunnel.stop();
  });

  it.skipIf(process.platform === 'win32')('AC-15: reports when the program quits early, when it is missing, and when the tunnel closes by itself', async () => {
    const early = new CloudflaredProvider({ path: fakeCloudflared('process.exit(1);') });
    await expect(early.start('http://127.0.0.1:1')).rejects.toThrow(/stopped before it gave a public address/);

    const silent = new CloudflaredProvider({ path: fakeCloudflared('setInterval(() => undefined, 1000);'), startTimeoutMs: 100 });
    await expect(silent.start('http://127.0.0.1:1')).rejects.toThrow(/did not give a public address/);

    const missing = new CloudflaredProvider({ path: tempDir() });
    expect(await missing.status()).toEqual({ available: false, reason: NOT_INSTALLED });
    await expect(missing.start('http://127.0.0.1:1')).rejects.toThrow(NOT_INSTALLED);

    const quits = new CloudflaredProvider({ path: fakeCloudflared("process.stdout.write('https://brief-1.trycloudflare.com\\n'); setTimeout(() => process.exit(0), 50);") });
    const tunnel = await quits.start('http://127.0.0.1:1');
    expect(await tunnel.closed).toMatch(/cloudflared stopped/);
  });
});
