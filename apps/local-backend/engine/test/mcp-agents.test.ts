import { existsSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { afterEach, describe, expect, it } from 'vitest';

import { AgentListBusyError, AgentRegistry, LIVE_WINDOW_MS, McpConnections } from '../src/mcp/agents.ts';
import { ADMIN_ROLE_TABLE } from '../src/roles.ts';
import { readOrCreateToken } from '../src/mcp/home.ts';
import { runMcpStdio } from '../src/mcp/stdio.ts';
import type { BackendInput } from '../src/schema.ts';

import { json, serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const SHOP: BackendInput = { name: 'shop', https: false, endpoints: [{ id: 'list', type: 'static', method: 'GET', path: '/products', body: [] }] };
const PING = '{"jsonrpc":"2.0","id":1,"method":"ping"}';

async function start(): Promise<{ home: string; mcp: string; shared: string; admin: (path: string, method?: string, body?: unknown) => Promise<Response> }> {
  const home = tempDir();
  const { backend } = await serve(SHOP, { mcp: { dir: home, profile: 'standard' } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  const admin = (path: string, method = 'GET', body?: unknown): Promise<Response> =>
    fetch(`http://127.0.0.1:${backend.admin.port}/__admin${path}`, {
      method,
      headers: { authorization: `Bearer ${backend.admin.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return { home, mcp: backend.mcp.url, shared: readOrCreateToken(home), admin };
}

const ping = (url: string, token: string, extra: Record<string, string> = {}): Promise<Response> =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, ...extra }, body: PING });

describe('AC-M19: a token for each agent', () => {
  it('AC-M19: revoking one agent\'s token makes only that agent get 401', async () => {
    const { admin, mcp, shared } = await start();
    const made = [];
    for (const name of ['claude-code', 'cursor']) {
      const response = await admin('/mcp/agents', 'POST', { name });
      expect(response.status).toBe(201);
      made.push((await json(response)) as { id: string; name: string; token: string });
    }
    const [one, two] = made;
    if (one === undefined || two === undefined) throw new Error('agents not made');
    for (const token of [one.token, two.token, shared]) expect((await ping(mcp, token)).status).toBe(200);
    const revoked = await admin(`/mcp/agents/${one.id}`, 'DELETE');
    expect(revoked.status).toBe(200);
    expect((await ping(mcp, one.token)).status).toBe(401);
    expect((await ping(mcp, two.token)).status).toBe(200);
    expect((await ping(mcp, shared)).status).toBe(200);
    expect((await ping(mcp, 'agt_nonsense')).status).toBe(401);
    expect((await admin(`/mcp/agents/${one.id}`, 'DELETE')).status).toBe(404);
  });

  it('AC-M19: lists agents without their tokens, and shows the token once', async () => {
    const { admin, home } = await start();
    const created = (await json(await admin('/mcp/agents', 'POST', { name: '  Claude Code  ', profile: 'full' }))) as { id: string; name: string; token: string };
    expect(created).toMatchObject({ name: 'Claude Code', token: expect.stringMatching(/^agt_[0-9a-f]{64}$/) as string });
    const list = (await (await admin('/mcp/agents')).json()) as Record<string, unknown>[];
    expect(list).toEqual([{ id: created.id, name: 'Claude Code', createdAt: expect.any(String) as string, lastUsedAt: null, profile: 'full' }]);
    expect(JSON.stringify(list)).not.toContain(created.token);
    // Stored hashed, in a file only this user reads.
    const file = readFileSync(join(home, 'agents.json'), 'utf8');
    expect(file).not.toContain(created.token);
    if (process.platform !== 'win32') expect(statSync(join(home, 'agents.json')).mode & 0o777).toBe(0o600);
  });

  it('AC-M19: the profile defaults to the saved one, and a wrong name or profile is a 400', async () => {
    const { admin } = await start();
    expect((await admin('/mcp/settings', 'PUT', { profile: 'standard' })).status).toBe(200);
    const made = (await json(await admin('/mcp/agents', 'POST', { name: 'a' }))) as { id: string };
    expect(((await (await admin('/mcp/agents')).json()) as { id: string; profile: string }[]).find((agent) => agent.id === made.id)?.profile).toBe('standard');
    expect((await admin('/mcp/agents', 'POST', { name: '' })).status).toBe(400);
    expect((await admin('/mcp/agents', 'POST', {})).status).toBe(400);
    expect((await admin('/mcp/agents', 'POST', { name: 'x', profile: 'root' })).status).toBe(400);
  });

  it('AC-M19: using a token records lastUsedAt and a connection, and live means seen in the last minute', async () => {
    const { admin, mcp } = await start();
    const agent = (await json(await admin('/mcp/agents', 'POST', { name: 'cursor' }))) as { id: string; token: string };
    expect(await (await admin('/mcp/connections')).json()).toEqual([]);
    await ping(mcp, agent.token);
    const list = (await (await admin('/mcp/agents')).json()) as { id: string; lastUsedAt: string | null }[];
    expect(Date.parse(list.find((item) => item.id === agent.id)?.lastUsedAt ?? '')).toBeGreaterThan(Date.now() - 10_000);
    const connections = (await (await admin('/mcp/connections')).json()) as Record<string, unknown>[];
    expect(connections).toEqual([{ agentId: agent.id, name: 'cursor', transport: 'http', lastSeenAt: expect.any(String) as string, live: true }]);
  });

  it('AC-M19: the shared token still works, shows as "Shared token", and a stdio relay shows as stdio', async () => {
    const { admin, mcp, shared } = await start();
    await ping(mcp, shared);
    await ping(mcp, shared, { 'x-tempo-mcp-transport': 'stdio' });
    const connections = (await (await admin('/mcp/connections')).json()) as { agentId: string | null; name: string; transport: string }[];
    expect(connections.map((item) => [item.agentId, item.name, item.transport]).sort()).toEqual([[null, 'Shared token', 'http'], [null, 'Shared token', 'stdio']]);
  });

  it('AC-M19: an agent profile narrows what the app allows and never widens it', async () => {
    const { admin, mcp } = await start();
    const readOnly = (await json(await admin('/mcp/agents', 'POST', { name: 'reader', profile: 'read-only' }))) as { token: string };
    const full = (await json(await admin('/mcp/agents', 'POST', { name: 'writer', profile: 'full' }))) as { token: string };
    const tools = async (token: string): Promise<string[]> => {
      const response = await fetch(mcp, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' });
      return ((await response.json()) as { result: { tools: { name: string }[] } }).result.tools.map((tool) => tool.name);
    };
    const narrow = await tools(readOnly.token);
    const wide = await tools(full.token);
    // The app's profile is "standard": a "full" agent gets no more than that, a "read-only" one gets less.
    expect(narrow.length).toBeLessThan(wide.length);
    expect(wide.some((name) => name.startsWith('delete') || name === 'run_handler')).toBe(false);
  });

  it('AC-M19: the connection list counts seen within 60 seconds as live', () => {
    let at = new Date('2026-01-01T00:00:00.000Z');
    const connections = new McpConnections(() => at);
    connections.record({ agentId: 'a', name: 'one', transport: 'http' });
    at = new Date(at.getTime() + LIVE_WINDOW_MS - 1);
    expect(connections.list()[0]?.live).toBe(true);
    at = new Date(at.getTime() + 2);
    expect(connections.list()[0]?.live).toBe(false);
  });

  it('AC-M19: the stdio relay can carry an agent token', async () => {
    const { home, admin } = await start();
    const agent = (await json(await admin('/mcp/agents', 'POST', { name: 'stdio-agent' }))) as { id: string; token: string };
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const session = await runMcpStdio({ home, stdin, stdout, token: agent.token });
    try {
      stdin.write(`${PING}\n`);
      await new Promise((resolve) => stdout.once('data', resolve));
      const connections = (await (await admin('/mcp/connections')).json()) as { agentId: string | null; transport: string }[];
      expect(connections.find((item) => item.agentId === agent.id)?.transport).toBe('stdio');
    } finally {
      await session.close();
    }
  });
});

describe('AC-M19: the agent registry', () => {
  it('AC-M19: the agent routes need the owner role, like the rest of MCP', () => {
    for (const key of ['GET /mcp/agents', 'POST /mcp/agents', 'DELETE /mcp/agents/:id', 'GET /mcp/connections']) expect(ADMIN_ROLE_TABLE[key], key).toBe('owner');
  });

  it('AC-M19: a held lock is never bypassed: the write fails with a busy error and the list is unchanged', () => {
    const dir = tempDir();
    const registry = new AgentRegistry(dir, () => new Date(), { staleMs: 60_000, waitMs: 300 });
    const kept = registry.create('kept');
    // A fresh lock held by someone else for longer than the wait: the writer must give up, not write without it.
    const lock = join(dir, 'agents.lock');
    writeFileSync(lock, '');
    expect(() => registry.create('blocked')).toThrow(AgentListBusyError);
    expect(() => registry.revoke(kept.id)).toThrow(AgentListBusyError);
    expect(existsSync(lock)).toBe(true);
    expect(registry.list().map((agent) => agent.name)).toEqual(['kept']);
  });

  it('AC-M19: a stale lock left by a crashed writer is taken over', () => {
    const dir = tempDir();
    const registry = new AgentRegistry(dir);
    registry.create('first');
    const lock = join(dir, 'agents.lock');
    writeFileSync(lock, '');
    const old = new Date(Date.now() - 60_000);
    utimesSync(lock, old, old);
    registry.create('second');
    expect(registry.list()).toHaveLength(2);
    expect(existsSync(lock)).toBe(false);
  });

  it('AC-M19: an authenticate that overlaps a revoke cannot bring the revoked agent back, and creates are not lost', () => {
    const dir = tempDir();
    const a = new AgentRegistry(dir);
    const b = new AgentRegistry(dir);
    const keep = a.create('keep');
    const gone = a.create('gone');
    expect(a.authenticate(gone.token)?.id).toBe(gone.id);
    // Interleave: one registry keeps authenticating the agent while the other revokes it and makes new ones.
    expect(b.revoke(gone.id)).toBe(true);
    for (let i = 0; i < 5; i += 1) {
      expect(a.authenticate(gone.token)).toBeUndefined();
      expect(a.authenticate(keep.token)?.id).toBe(keep.id);
    }
    const added = [b.create('x'), a.create('y'), b.create('z')];
    const names = a.list().map((agent) => agent.name).sort();
    expect(names).toEqual(['keep', 'x', 'y', 'z']);
    expect(added.every((agent) => a.authenticate(agent.token)?.id === agent.id)).toBe(true);
    expect(readFileSync(join(dir, 'agents.json'), 'utf8')).not.toContain(gone.id);
    expect(readFileSync(join(dir, 'agents-usage.json'), 'utf8')).not.toContain(gone.id);
    expect(new AgentRegistry(dir).authenticate(gone.token)).toBeUndefined();
  });

  it('AC-M19: a revoked agent gets 401 even while it keeps calling', async () => {
    const { admin, mcp } = await start();
    const agent = (await json(await admin('/mcp/agents', 'POST', { name: 'busy' }))) as { id: string; token: string };
    const calls = Array.from({ length: 10 }, () => ping(mcp, agent.token));
    const revoke = admin(`/mcp/agents/${agent.id}`, 'DELETE');
    await Promise.all([...calls, revoke]);
    expect((await ping(mcp, agent.token)).status).toBe(401);
    expect(((await (await admin('/mcp/agents')).json()) as unknown[]).length).toBe(0);
  });

  it('AC-M19: keeps only hashes, survives a new instance, and throttles lastUsedAt writes', () => {
    const dir = tempDir();
    let at = new Date('2026-01-01T00:00:00.000Z');
    const registry = new AgentRegistry(dir, () => at);
    const made = registry.create('one', 'standard');
    expect(new AgentRegistry(dir).authenticate(made.token)?.id).toBe(made.id);
    expect(registry.authenticate(made.token)?.lastUsedAt).toBe(at.toISOString());
    expect(registry.list()[0]?.lastUsedAt).toBe(at.toISOString());
    const first = at.toISOString();
    at = new Date(at.getTime() + 1_000);
    registry.authenticate(made.token);
    expect(registry.list()[0]?.lastUsedAt).toBe(first);
    at = new Date(at.getTime() + 10_000);
    registry.authenticate(made.token);
    expect(registry.list()[0]?.lastUsedAt).toBe(at.toISOString());
    expect(registry.authenticate(made.token.slice(0, -1))).toBeUndefined();
    expect(registry.authenticate(undefined)).toBeUndefined();
    expect(registry.revoke(made.id)).toBe(true);
    expect(registry.authenticate(made.token)).toBeUndefined();
    expect(registry.revoke(made.id)).toBe(false);
  });
});
