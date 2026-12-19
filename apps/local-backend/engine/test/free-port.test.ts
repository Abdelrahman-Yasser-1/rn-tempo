import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { BackendRegistry } from '../src/hub-backends.ts';

const dirs: string[] = [];
const blockers: Server[] = [];
afterEach(async () => {
  await Promise.all(blockers.splice(0).map((server) => new Promise((done) => server.close(done))));
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const temp = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'lb-port-'));
  dirs.push(dir);
  return dir;
};
const base = 52_000 + Math.floor(Math.random() * 5_000);

/** Holds a port, like another program would. */
function occupy(port: number, host = '127.0.0.1'): Promise<void> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(port, host, () => {
      blockers.push(server);
      resolve();
    });
  });
}

const portOf = (dir: string, id: string): number => (JSON.parse(readFileSync(join(dir, id, 'backend.json'), 'utf8')) as { port: number }).port;

describe('AC-M23: UX-4: a free port at create time', () => {
  it('AC-M23: UX-4: two creates with the same preset get different ports, and the second says so', async () => {
    const dir = temp();
    const registry = new BackendRegistry(dir, { firstPort: base, start: { userDataHome: temp() } });
    const first = await registry.create({ id: 'one', name: 'one', preset: 'products', port: null });
    const second = await registry.create({ id: 'two', name: 'two', preset: 'products', port: null });
    expect(first.portChange).toBeNull();
    expect(portOf(dir, 'one')).toBe(base);
    expect(portOf(dir, 'two')).not.toBe(portOf(dir, 'one'));
    expect(second.portChange).toMatchObject({ requested: base, assigned: base + 1 });
    // The same port asked for twice: the second asks for a taken one and is moved.
    const third = await registry.create({ id: 'three', name: 'three', preset: 'products', port: base });
    expect(third.portChange).toMatchObject({ requested: base, assigned: portOf(dir, 'three') });
    expect(third.portChange?.assigned).not.toBe(base);
    expect(third.portChange?.reason).toContain('belongs to another backend');
    expect(new Set([portOf(dir, 'one'), portOf(dir, 'two'), portOf(dir, 'three')]).size).toBe(3);
  });

  it('AC-M23: UX-4: a port something listens on is skipped', async () => {
    const dir = temp();
    await occupy(base + 100);
    const registry = new BackendRegistry(dir, { firstPort: base + 100, start: { userDataHome: temp() } });
    const made = await registry.create({ id: 'shop', name: 'shop', preset: 'empty', port: null });
    expect(made.portChange).toMatchObject({ requested: base + 100, assigned: base + 101 });
    expect(made.portChange?.reason).toContain('already in use');
    expect(portOf(dir, 'shop')).toBe(base + 101);
  });

  it('AC-M23: UX-4: a start that hits a port in use carries suggestedPort, on the answer and on the status', async () => {
    const dir = temp();
    const registry = new BackendRegistry(dir, { firstPort: base + 200, start: { https: false, host: '127.0.0.1', watch: false, userDataHome: temp() } });
    try {
      await registry.create({ id: 'a', name: 'a', preset: 'empty', port: null });
      await occupy(portOf(dir, 'a'));
      await expect(registry.start('a', null)).rejects.toMatchObject({ extra: { suggestedPort: expect.any(Number) as number } });
      const status = registry.status('a');
      expect(status.state).toBe('error');
      expect(status.error).toContain('already in use');
      expect(status.suggestedPort).toBeGreaterThan(portOf(dir, 'a'));
      // "Use port N": start there.
      const started = await registry.start('a', status.suggestedPort);
      expect(started).toMatchObject({ state: 'running', port: status.suggestedPort, suggestedPort: null });
    } finally {
      await registry.stopAll();
    }
  });
});

describe('AC-M23: UX-4: the CLI', () => {
  const cli = join(import.meta.dirname, '../src/cli.ts');

  it('AC-M23: UX-4: create without --port moves off a taken preset port and says so', async () => {
    try {
      await occupy(8443, '0.0.0.0');
    } catch {
      // Another program already holds it, which is the case under test.
    }
    const dir = join(temp(), 'made');
    const result = spawnSync('node', [cli, 'create', dir, '--preset', 'empty'], { encoding: 'utf8', timeout: 30_000 });
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('Port 8443 is already in use');
    const line = JSON.parse(result.stdout.trim().split('\n')[0] ?? '{}') as { event: string; port: number; requestedPort: number };
    expect(line).toMatchObject({ event: 'created', requestedPort: 8443 });
    expect(line.port).toBeGreaterThan(8443);
    expect((JSON.parse(readFileSync(join(dir, 'backend.json'), 'utf8')) as { port: number }).port).toBe(line.port);
  });

  it('AC-M23: UX-4: create with --port keeps the port it was given', () => {
    const dir = join(temp(), 'fixed');
    const result = spawnSync('node', [cli, 'create', dir, '--preset', 'empty', '--port', String(base + 300)], { encoding: 'utf8', timeout: 30_000 });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout.trim()) as unknown).toMatchObject({ event: 'created', port: base + 300 });
  });

  it('AC-M23: UX-4: serve on a port in use prints one JSON error line with suggestedPort and exits 1', async () => {
    const dir = join(temp(), 'busy');
    expect(spawnSync('node', [cli, 'create', dir, '--preset', 'empty', '--port', String(base + 400)], { encoding: 'utf8', timeout: 30_000 }).status).toBe(0);
    await occupy(base + 400);
    const result = spawnSync('node', [cli, 'serve', dir, '--http', '--no-mcp'], { encoding: 'utf8', timeout: 30_000 });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Port ${String(base + 400)} is already in use`);
    expect(JSON.parse(result.stdout.trim().split('\n')[0] ?? '{}') as unknown).toMatchObject({ event: 'error', code: 'EADDRINUSE', port: base + 400, suggestedPort: base + 401 });
  });
});
