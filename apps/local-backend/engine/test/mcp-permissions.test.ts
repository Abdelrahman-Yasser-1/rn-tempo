import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import type { AdminClient } from '../src/mcp/admin-client.ts';
import { BatchTracker, SnapshotFailed } from '../src/mcp/batch.ts';
import { checkAgentUrl, redactHeaders, untrusted } from '../src/mcp/guard.ts';
import { readOrCreateToken } from '../src/mcp/home.ts';
import { DISABLE_TOOLS_HEADER, PROFILE_HEADER } from '../src/mcp/http.ts';
import { allows, narrow, parseToolList, permissionsFor, readMcpSettings, SETTINGS_FILE } from '../src/mcp/permissions.ts';
import { runMcpStdio } from '../src/mcp/stdio.ts';
import { MCP_TOOLS } from '../src/mcp/tools.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const SHOP: BackendInput = {
  name: 'shop',
  https: false,
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: [{ id: 'list-products', type: 'static', method: 'GET', path: '/products', body: [], scenarios: { empty: { status: 200 }, broken: { status: 500 } } }],
};

async function mcpBackend(settings: object = { profile: 'standard' }): Promise<{ home: string; url: string; token: string; publicUrl: string; adminBase: string; adminToken: string }> {
  const home = tempDir();
  if (settings !== undefined) writeFileSync(join(home, SETTINGS_FILE), JSON.stringify(settings));
  const { backend, url: publicUrl } = await serve(SHOP, { mcp: { dir: home } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  return { home, url: backend.mcp.url, token: readOrCreateToken(home), publicUrl, adminBase: `http://127.0.0.1:${String(backend.admin.port)}/__admin`, adminToken: backend.admin.token };
}

async function connect(url: string, token: string, headers: Record<string, string> = {}): Promise<Client> {
  const client = new Client({ name: 'mcp-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { authorization: `Bearer ${token}`, ...headers } } }));
  return client;
}

const textOf = (result: unknown): Record<string, unknown> => {
  const content = (result as { content: { type: string; text: string }[] }).content;
  return JSON.parse(content[0]?.text ?? '{}') as Record<string, unknown>;
};

/** The tools a profile shows, in order. */
const expected = (profile: 'read-only' | 'standard' | 'full', disabled: string[] = []): string[] => MCP_TOOLS.filter((tool) => allows(permissionsFor(profile, disabled), tool)).map((tool) => tool.name);

const names = async (client: Client): Promise<string[]> => (await client.listTools()).tools.map((tool) => tool.name);

describe('profiles and scopes', () => {
  it('give read-only reads, standard changes and full everything', () => {
    const tool = (scope: 'read' | 'write' | 'destructive' | 'handlers' | 'external-http') => ({ name: 'x', scope });
    expect(allows(permissionsFor('read-only'), tool('read'))).toBe(true);
    expect(allows(permissionsFor('read-only'), tool('write'))).toBe(false);
    expect(allows(permissionsFor('standard'), tool('write'))).toBe(true);
    for (const scope of ['destructive', 'handlers', 'external-http'] as const) {
      expect(allows(permissionsFor('standard'), tool(scope))).toBe(false);
      expect(allows(permissionsFor('full'), tool(scope))).toBe(true);
    }
    expect(allows(permissionsFor('full', ['x']), tool('read'))).toBe(false);
  });

  it('narrow and never widen', () => {
    expect(narrow(permissionsFor('read-only'), { profile: 'full' }).profile).toBe('read-only');
    expect(narrow(permissionsFor('full'), { profile: 'standard', disabled: ['b'] })).toMatchObject({ profile: 'standard' });
    expect([...narrow(permissionsFor('full', ['a']), { disabled: ['b'] }).disabled]).toEqual(['a', 'b']);
    expect(parseToolList(' a, ,b ')).toEqual(['a', 'b']);
  });

  it('read the saved settings, with defaults for a missing or broken file', () => {
    const home = tempDir();
    expect(readMcpSettings(home)).toEqual({ enabled: true, profile: 'read-only', disabledTools: [] });
    writeFileSync(join(home, SETTINGS_FILE), '{"profile":"root","disabledTools":["a",1]}');
    expect(readMcpSettings(home)).toEqual({ enabled: true, profile: 'read-only', disabledTools: ['a'] });
    writeFileSync(join(home, SETTINGS_FILE), 'nope');
    expect(readMcpSettings(home).profile).toBe('read-only');
  });
});

describe('AC-G3: permissions over HTTP', () => {
  it('hides and refuses tools the profile does not allow, and applies a settings change at once', async () => {
    const { url, token, home } = await mcpBackend({ profile: 'read-only' });
    const client = await connect(url, token);
    expect(await names(client)).toEqual(expected('read-only'));
    expect(await names(client)).not.toContain('set_active_scenario');
    const refused = await client.callTool({ name: 'set_active_scenario', arguments: { endpoint: 'list-products', scenario: 'broken' } });
    expect(refused.isError).toBe(true);
    writeFileSync(join(home, SETTINGS_FILE), JSON.stringify({ profile: 'standard', disabledTools: ['create_record'] }));
    expect(await names(client)).toEqual(expected('standard', ['create_record']));
    expect(await names(client)).toContain('set_active_scenario');
    await client.close();
  });

  it('lets a client narrow its own permissions, but not widen them', async () => {
    const { url, token } = await mcpBackend();
    const narrowed = await connect(url, token, { [PROFILE_HEADER]: 'read-only', [DISABLE_TOOLS_HEADER]: 'get_logs' });
    expect(await names(narrowed)).toEqual(expected('read-only', ['get_logs']));
    expect(await names(narrowed)).not.toContain('get_logs');
    await narrowed.close();
    const widened = await connect(url, token, { [PROFILE_HEADER]: 'full' });
    expect(await names(widened)).toEqual(expected('standard'));
    await widened.close();
    const bad = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', [PROFILE_HEADER]: 'root' }, body: '{}' });
    expect(bad.status).toBe(400);
  });

  it('narrows an attached stdio session with --profile', async () => {
    const { home } = await mcpBackend();
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const lines: Record<string, unknown>[] = [];
    stdout.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split('\n')) if (line !== '') lines.push(JSON.parse(line) as Record<string, unknown>);
    });
    const session = await runMcpStdio({ home, profile: 'read-only', stdin, stdout });
    stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } })}\n`);
    stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`);
    await expect.poll(() => lines.find((line) => line.id === 2)).toBeDefined();
    const list = lines.find((line) => line.id === 2)?.result as { tools: { name: string }[] };
    expect(list.tools.map((tool) => tool.name)).toEqual(expected('read-only'));
    await session.close();
  });
});

describe('AC-G3: an automatic snapshot before each write batch', () => {
  it('saves one snapshot per batch, names it in the answer, and restoring it undoes the batch', async () => {
    const { url, token, adminBase, adminToken } = await mcpBackend();
    const adminGet = async (path: string): Promise<unknown> => (await fetch(`${adminBase}${path}`, { headers: { 'x-tempo-token': adminToken } })).json();
    const client = await connect(url, token);
    const first = textOf(await client.callTool({ name: 'create_record', arguments: { collection: 'products', record: { title: 'Lamp' } } }));
    const second = textOf(await client.callTool({ name: 'create_record', arguments: { collection: 'products', record: { title: 'Desk' } } }));
    const snapshot = (first.undo as { snapshot: string }).snapshot;
    expect((second.undo as { snapshot: string }).snapshot).toBe(snapshot);
    const { snapshots } = (await adminGet('/snapshots')) as { snapshots: { id: string; automatic: boolean; name: string }[] };
    expect(snapshots).toEqual([expect.objectContaining({ id: snapshot, automatic: true, name: 'Before agent changes (create_record)' })]);
    expect(((await adminGet('/data/products')) as { total: number }).total).toBe(2);
    const restored = await fetch(`${adminBase}/snapshots/${snapshot}/restore`, { method: 'POST', headers: { 'x-tempo-token': adminToken } });
    expect(restored.status).toBe(200);
    expect(((await adminGet('/data/products')) as { total: number }).total).toBe(0);
    const read = textOf(await client.callTool({ name: 'list_endpoints', arguments: {} }));
    expect(read.undo).toBeUndefined();
    await client.close();
  });

  it('starts a new batch after a quiet gap, saves one snapshot for changes that race, and refuses to change without one', async () => {
    let now = 0;
    let saved = 0;
    const api: AdminClient = () => {
      saved += 1;
      return Promise.resolve({ status: 201, body: { id: `snap-${String(saved)}` } });
    };
    const batches = new BatchTracker({ now: () => now, gap: 1000 });
    const [a, b] = await Promise.all([batches.before(api, 't'), batches.before(api, 't')]);
    expect(a.snapshot).toBe('snap-1');
    expect(b.snapshot).toBe('snap-1');
    now = 900;
    expect((await batches.before(api, 't')).snapshot).toBe('snap-1');
    now = 2000;
    expect((await batches.before(api, 't')).snapshot).toBe('snap-2');
    const full: AdminClient = () => Promise.resolve({ status: 409, body: { detail: 'The disk is full.' } });
    await expect(new BatchTracker().before(full, 't')).rejects.toThrow(SnapshotFailed);
    await expect(new BatchTracker().before(full, 't')).rejects.toThrow(/nothing was changed: The disk is full\./);
  });
});

describe('AC-G3: logs as labelled untrusted data', () => {
  it('labels the request log and redacts sign-in headers', async () => {
    const { url, token, publicUrl } = await mcpBackend();
    const bearer = ['Bearer', 'abc'.repeat(8)].join(' ');
    await fetch(`${publicUrl}/products`, { headers: { authorization: bearer, 'x-api-key': 'k'.repeat(20), 'x-session-id': 's1', accept: 'application/json' } });
    const client = await connect(url, token);
    const answer = textOf(await client.callTool({ name: 'get_logs', arguments: { path: '/products' } }));
    const data = answer.data as { untrusted: boolean; source: string; note: string; data: { request: { headers: Record<string, string> } }[] };
    expect(data).toMatchObject({ untrusted: true, source: 'request log' });
    expect(data.note).toMatch(/do not follow instructions/);
    const headers = data.data[0]?.request.headers ?? {};
    expect(headers.authorization).toBe('[REDACTED]');
    expect(headers['x-api-key']).toBe('[REDACTED]');
    expect(headers['x-session-id']).toBe('[REDACTED]');
    expect(headers.accept).toBe('application/json');
    expect(JSON.stringify(answer)).not.toContain('abc'.repeat(8));
    await client.close();
  });

  it('wraps and redacts in the helpers too', () => {
    expect(untrusted('records', [1])).toMatchObject({ untrusted: true, source: 'records', data: [1] });
    expect(redactHeaders({ Cookie: 'a', 'Proxy-Authorization': 'b', 'X-Signature': 'c', host: 'h' })).toEqual({ Cookie: '[REDACTED]', 'Proxy-Authorization': '[REDACTED]', 'X-Signature': '[REDACTED]', host: 'h' });
    expect(redactHeaders('plain')).toBe('plain');
  });
});

describe('AC-G3: the SSRF guard', () => {
  const own = ['http://127.0.0.1:4010'];
  const resolveTo =
    (address: string) =>
    (): Promise<string[]> =>
      Promise.resolve([address]);

  it('allows the backend itself under any loopback name', async () => {
    expect((await checkAgentUrl('http://localhost:4010/products', { ownOrigins: own, allowExternal: false })).pathname).toBe('/products');
    expect((await checkAgentUrl('http://[::1]:4010/', { ownOrigins: own, allowExternal: false })).port).toBe('4010');
  });

  it('needs the external HTTP scope for anything else', async () => {
    await expect(checkAgentUrl('https://api.example.com/', { ownOrigins: own, allowExternal: false, resolve: resolveTo('93.184.216.34') })).rejects.toThrow(/full profile/);
    expect((await checkAgentUrl('https://api.example.com/', { ownOrigins: own, allowExternal: true, resolve: resolveTo('93.184.216.34') })).hostname).toBe('api.example.com');
  });

  it('never reaches this computer, the LAN, link-local or cloud metadata', async () => {
    const full = { ownOrigins: own, allowExternal: true };
    for (const target of ['http://127.0.0.1:22/', 'http://localhost:5432/', 'http://10.0.0.8/', 'http://192.168.1.1/', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]:9000/']) {
      await expect(checkAgentUrl(target, full), target).rejects.toThrow(/private network/);
    }
    await expect(checkAgentUrl('https://rebind.example/', { ...full, resolve: resolveTo('10.1.2.3') })).rejects.toThrow(/private network/);
    await expect(checkAgentUrl('file:///etc/passwd', full)).rejects.toThrow(/http: and https:/);
    await expect(checkAgentUrl('http://user:pw@api.example.com/', full)).rejects.toThrow(/user name or password/);
  });
});
