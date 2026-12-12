import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import type { RunningBackend } from '../src/app.ts';
import { AgentActivity, parseActivityReport } from '../src/mcp/activity.ts';
import { readOrCreateToken } from '../src/mcp/home.ts';
import { SETTINGS_FILE } from '../src/mcp/permissions.ts';
import type { BackendInput } from '../src/schema.ts';
import type { AgentActivityList, McpStatus } from '../src/shared/admin-api.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const SHOP: BackendInput = {
  name: 'shop',
  https: false,
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string', required: true }], seed: [{ title: 'Lamp' }] }],
  endpoints: [{ id: 'hello', type: 'static', method: 'GET', path: '/hello', body: { hello: 'world' } }],
};

async function adminCall(backend: RunningBackend, method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
    method,
    headers: { 'x-tempo-token': backend.admin.token, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, body: text === '' ? undefined : (JSON.parse(text) as unknown) };
}

async function start(settings: Record<string, unknown> = { profile: 'full' }): Promise<{ backend: RunningBackend; home: string; url: string }> {
  const home = tempDir();
  writeFileSync(join(home, SETTINGS_FILE), JSON.stringify(settings));
  const { backend, url } = await serve(SHOP, { mcp: { dir: home } });
  return { backend, home, url };
}

async function connect(url: string, home: string): Promise<Client> {
  const client = new Client({ name: 'mcp-activity', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { authorization: `Bearer ${readOrCreateToken(home)}` } } }));
  return client;
}

/** The feed, once it holds `count` entries: tools report a call without waiting for the answer. */
async function activity(backend: RunningBackend, count: number): Promise<AgentActivityList['entries']> {
  for (let tries = 0; tries < 50; tries += 1) {
    const { body } = await adminCall(backend, 'GET', '/mcp/activity');
    const { entries } = body as AgentActivityList;
    if (entries.length >= count) return entries;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error(`the feed never held ${String(count)} entries`);
}

describe('AC-G4: the Agent activity feed', () => {
  it('keeps the newest calls first, up to its limit', () => {
    const feed = new AgentActivity({ limit: 2 });
    for (const tool of ['a', 'b', 'c']) feed.record({ tool, title: tool, scope: 'read', ok: true, summary: 'ok' });
    expect(feed.list().map((entry) => entry.tool)).toEqual(['c', 'b']);
    expect(feed.list(1)).toHaveLength(1);
  });

  it('accepts only well-formed reports and shortens long summaries', () => {
    expect(parseActivityReport({ tool: 'x', title: 'X', scope: 'root', ok: true, summary: 's' })).toBeUndefined();
    expect(parseActivityReport({ tool: 'x', title: 'X', scope: 'read', ok: 'yes', summary: 's' })).toBeUndefined();
    expect(parseActivityReport({ tool: 'x', title: 'X', scope: 'write', ok: true, summary: 's', undo: 7 })).toBeUndefined();
    const report = parseActivityReport({ tool: 'x', title: 'X', scope: 'write', ok: true, summary: 'y'.repeat(400), undo: 'snap', extra: 1 });
    expect(report?.summary).toHaveLength(301);
    expect(report).not.toHaveProperty('extra');
  });

  it('records each tool call, and Undo restores the batch the changes belong to', async () => {
    const { backend, home, url } = await start();
    if (backend.mcp === undefined) throw new Error('no MCP endpoint');
    const client = await connect(backend.mcp.url, home);
    await client.callTool({ name: 'list_endpoints', arguments: {} });
    await client.callTool({ name: 'update_record', arguments: { collection: 'products', id: 1, changes: { title: 'Desk' } } });
    await client.callTool({ name: 'create_endpoint', arguments: { endpoint: { id: 'bye', type: 'static', method: 'GET', path: '/bye', body: {} } } });
    await client.callTool({ name: 'get_record', arguments: { collection: 'products', id: 99 } });
    const entries = await activity(backend, 4);
    expect(entries.map((entry) => [entry.tool, entry.ok])).toEqual([
      ['get_record', false],
      ['create_endpoint', true],
      ['update_record', true],
      ['list_endpoints', true],
    ]);
    const [missing, created, updated, listed] = entries;
    expect(listed?.undo).toBeUndefined();
    expect(missing?.undo).toBeUndefined();
    expect(updated?.scope).toBe('write');
    expect(updated?.undo).toBeTruthy();
    expect(created?.undo).toBe(updated?.undo);

    expect((await fetch(`${url}/bye`)).status).toBe(200);
    expect((await adminCall(backend, 'POST', `/snapshots/${updated?.undo ?? ''}/restore`)).status).toBe(200);
    expect((await fetch(`${url}/bye`)).status).toBe(404);
    const { body } = await adminCall(backend, 'GET', '/data/products/1');
    expect(body).toMatchObject({ title: 'Lamp' });
    await client.close();
  });

  it('refuses a report the feed cannot show', async () => {
    const { backend } = await start();
    const answer = await adminCall(backend, 'POST', '/mcp/activity', { tool: 'x' });
    expect(answer.status).toBe(400);
  });
});

describe('AC-G4: MCP settings from the app', () => {
  it('shows the endpoint, the folder and which tools the profile allows', async () => {
    const { backend } = await start({ profile: 'read-only' });
    const { status, body } = await adminCall(backend, 'GET', '/mcp');
    expect(status).toBe(200);
    const mcp = body as McpStatus;
    expect(mcp.available).toBe(true);
    expect(mcp.url).toBe(backend.mcp?.url);
    expect(mcp.dir).toBe(backend.engine.folder.dir);
    expect(mcp.settings).toEqual({ enabled: true, profile: 'read-only', disabledTools: [] });
    expect(mcp.tools.find((tool) => tool.name === 'status')).toMatchObject({ scope: 'read', allowed: true });
    expect(mcp.tools.find((tool) => tool.name === 'update_record')).toMatchObject({ scope: 'write', allowed: false });
  });

  it('saves the profile and turned-off tools, and refuses unknown ones', async () => {
    const { backend, home } = await start();
    const saved = await adminCall(backend, 'PUT', '/mcp/settings', { profile: 'standard', disabledTools: ['update_record', 'update_record'] });
    expect(saved.status).toBe(200);
    const mcp = saved.body as McpStatus;
    expect(mcp.settings).toEqual({ enabled: true, profile: 'standard', disabledTools: ['update_record'] });
    expect(mcp.tools.find((tool) => tool.name === 'update_record')?.allowed).toBe(false);
    expect(mcp.tools.find((tool) => tool.name === 'delete_endpoint')?.allowed).toBe(false);
    expect(JSON.parse(readFileSync(join(home, SETTINGS_FILE), 'utf8'))).toEqual({ enabled: true, profile: 'standard', disabledTools: ['update_record'] });

    expect((await adminCall(backend, 'PUT', '/mcp/settings', { profile: 'root' })).status).toBe(400);
    expect((await adminCall(backend, 'PUT', '/mcp/settings', { disabledTools: ['nope'] })).status).toBe(400);
    expect((await adminCall(backend, 'PUT', '/mcp/settings', { enabled: 'yes' })).status).toBe(400);
  });

  it('closes the endpoint when turned off and opens it again on the same address', async () => {
    const { backend, home } = await start();
    const url = backend.mcp?.url ?? '';
    const off = await adminCall(backend, 'PUT', '/mcp/settings', { enabled: false });
    expect((off.body as McpStatus).url).toBeNull();
    await expect(fetch(url, { method: 'POST' })).rejects.toThrow();
    const on = await adminCall(backend, 'PUT', '/mcp/settings', { enabled: true });
    expect((on.body as McpStatus).url).toBe(url);
    const client = await connect(url, home);
    expect((await client.listTools()).tools.length).toBeGreaterThan(0);
    await client.close();
  });

  it('stays closed at start when it was turned off', async () => {
    const { backend } = await start({ enabled: false });
    expect(backend.mcp).toBeUndefined();
    expect(((await adminCall(backend, 'GET', '/mcp')).body as McpStatus).url).toBeNull();
  });

  it('gives the owner the token clients send', async () => {
    const { backend, home } = await start();
    const { body } = await adminCall(backend, 'GET', '/mcp/token');
    expect(body).toEqual({ token: readOrCreateToken(home) });
  });

  it('says why a backend started without MCP has no settings', async () => {
    const { backend } = await serve(SHOP);
    const mcp = (await adminCall(backend, 'GET', '/mcp')).body as McpStatus;
    expect(mcp).toMatchObject({ available: false, url: null });
    expect(mcp.reason).toBeTruthy();
    expect((await adminCall(backend, 'GET', '/mcp/token')).status).toBe(409);
    expect((await adminCall(backend, 'PUT', '/mcp/settings', { profile: 'full' })).status).toBe(409);
  });
});
