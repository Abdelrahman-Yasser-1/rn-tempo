import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { AccessKey } from '../src/access-key.ts';
import { BackendRegistry } from '../src/hub-backends.ts';
import { ADMIN_ROLE_TABLE } from '../src/roles.ts';
import type { BackendInput } from '../src/schema.ts';
import { serve, stopAll, tempDir } from './helpers.ts';
import { endpoints, openSse } from './realtime-helpers.ts';

const dirs: string[] = [];
afterEach(async () => {
  await stopAll();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

it('AC-M2: a backend started through the hub binds by its listenOnNetwork field', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lb-hub-bind-'));
  dirs.push(dir);
  const registry = new BackendRegistry(dir, { start: { https: false, watch: false, userDataHome: tempDir() }, firstPort: 40_000 + Math.floor(Math.random() * 10_000) });
  try {
    for (const [id, preset, host] of [['quiet', 'empty', '127.0.0.1'], ['open', 'tempo-template', '0.0.0.0']] as const) {
      await registry.create({ id, name: id, preset, port: null });
      const status = await registry.start(id, null);
      expect(status.state, id).toBe('running');
      const running = (registry as unknown as { entry: (id: string) => { running?: { publicServer: { address(): { address: string } } } } }).entry(id).running;
      expect(running?.publicServer.address().address, id).toBe(host);
    }
  } finally { await registry.stopAll(); }
});

it('AC-M2: an empty or malformed access-key file is replaced and never accepts an empty key', () => {
  const dir = tempDir();
  const key = new AccessKey(dir);
  for (const stored of ['', 'short', `${'a'.repeat(64)}\n`, 'z'.repeat(64)]) {
    writeFileSync(join(dir, 'access-key'), stored);
    const fresh = key.read();
    expect(fresh, JSON.stringify(stored)).toMatch(/^[0-9a-f]{64}$/);
    expect(key.accepts('')).toBe(false);
    expect(key.accepts(undefined)).toBe(false);
    expect(key.accepts(fresh)).toBe(true);
  }
});

const cookieBackend = (): BackendInput => ({
  name: 'cookie',
  auth: { mode: 'both', seedUsers: [{ username: 'emilys', password: 'emilyspass' }] },
  collections: [{ name: 'notes', fields: [{ name: 'title', type: 'string' }] }] as BackendInput['collections'],
  cors: { origins: ['http://localhost:*', 'http://127.0.0.1:*'], credentials: true },
  endpoints: endpoints([
    { id: 'post.auth.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' },
    { id: 'post.notes', type: 'crud', collection: 'notes', action: 'create', method: 'POST', path: '/notes', auth: 'bearer' },
    { id: 'get.live', type: 'sse', method: 'GET', path: '/live', auth: 'bearer' },
  ]),
});

it('AC-M11: a cookie write and a cookie stream accept a localhost wildcard-port origin and refuse a lookalike host', async () => {
  const { url } = await serve(cookieBackend());
  const login = await fetch(`${url}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'emilys', password: 'emilyspass' }) });
  expect(login.status).toBe(200);
  const cookie = login.headers.getSetCookie().map((item) => item.split(';')[0] ?? '').join('; ');
  const write = (origin: string): Promise<Response> => fetch(`${url}/notes`, { method: 'POST', headers: { 'content-type': 'application/json', cookie, origin, 'sec-fetch-site': 'cross-site' }, body: JSON.stringify({ title: 'x' }) });
  expect((await write('http://localhost:5173')).status).toBe(201);
  expect((await write('http://localhost.evil.com')).status).toBe(403);
  expect((await write('http://evil.com:5173')).status).toBe(403);
  const ok = await openSse(`${url}/live`, { cookie, origin: 'http://localhost:5173' });
  expect(ok.status).toBe(200);
  ok.close();
  expect((await openSse(`${url}/live`, { cookie, origin: 'http://localhost.evil.com' })).status).toBe(403);
});

it('AC-M1: both trust routes are owner-only', () => {
  expect(ADMIN_ROLE_TABLE['GET /trust']).toBe('owner');
  expect(ADMIN_ROLE_TABLE['PUT /trust']).toBe('owner');
});
