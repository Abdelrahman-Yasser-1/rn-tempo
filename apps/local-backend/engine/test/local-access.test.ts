import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { fixture, publicRequest } from './wp1-helpers.ts';
import { startBackend } from '../src/app.ts';
import { tempDir } from './helpers.ts';
import { writeFileSync } from 'node:fs';
import { parseBackend } from '../src/schema.ts';
import { publicHost } from '../src/server.ts';

it('AC-M2: selects loopback or network, retaining network for legacy definitions', () => {
  expect(publicHost(parseBackend({ name: 'legacy' }))).toBe('0.0.0.0');
  expect(publicHost(parseBackend({ name: 'private', listenOnNetwork: false }))).toBe('127.0.0.1');
  expect(publicHost(parseBackend({ name: 'network', listenOnNetwork: true }))).toBe('0.0.0.0');
});

it('AC-M2: local access keys persist, protect public requests and rotate immediately', async () => {
  const definition = { name: 'key', publicAccess: 'key' as const, endpoints: [{ id: 'hello', type: 'static' as const, method: 'GET' as const, path: '/hello', body: 'hello' }] };
  const backend = fixture(definition);
  let key: string;
  try {
    expect((await publicRequest(backend.engine, '/hello')).status).toBe(401);
    const reply = await backend.call('/access-key');
    key = (reply.body as { key: string }).key;
    expect(key.length).toBeGreaterThanOrEqual(32);
    expect(statSync(join(backend.dir, '.data/access-key')).mode & 0o777).toBe(0o600);
    expect(readFileSync(join(backend.dir, '.data/access-key'), 'utf8')).toBe(key);
    expect((await publicRequest(backend.engine, '/hello', { 'x-tempo-access-key': key })).status).toBe(200);
    const rotated = (await backend.call('/access-key/rotate', 'POST')).body as { key: string };
    expect(rotated.key).not.toBe(key);
    expect((await publicRequest(backend.engine, '/hello', { 'x-tempo-access-key': key })).status).toBe(401);
    expect((await publicRequest(backend.engine, '/hello', { 'x-tempo-access-key': rotated.key })).status).toBe(200);
    key = rotated.key;
    expect((await backend.call('/settings/network', 'PUT', { listenOnNetwork: false, publicAccess: 'open' })).status).toBe(200);
    expect((await backend.call('/settings/network')).body).toMatchObject({ listenOnNetwork: false, publicAccess: 'open' });
    expect((await publicRequest(backend.engine, '/hello')).status).toBe(200);
  } finally { backend.engine.close(); }
  const again = fixture(definition, {}, backend.dir);
  try { expect((await again.call('/access-key')).body).toEqual({ key }); }
  finally { again.engine.close(); }
});

it('AC-M2: a backend.json without listenOnNetwork really listens on every interface; only false is loopback', async () => {
  const bind = async (extra: object): Promise<string> => {
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify({ name: 'bind', https: false, ...extra }));
    const running = await startBackend(dir, { port: 0, https: false });
    try { return String((running.publicServer.address() as { address: string }).address); }
    finally { await running.stop(); }
  };
  expect(await bind({})).toBe('0.0.0.0');
  expect(await bind({ listenOnNetwork: true })).toBe('0.0.0.0');
  expect(await bind({ listenOnNetwork: false })).toBe('127.0.0.1');
  expect(readFileSync(join(import.meta.dirname, '../../../../template/backend/backend.json'), 'utf8')).not.toContain('"listenOnNetwork": false');
});
