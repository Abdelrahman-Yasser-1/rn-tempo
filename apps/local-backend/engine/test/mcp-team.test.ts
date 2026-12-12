import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { rawCall, startSite, stopTeams, type Site } from './team-helpers.ts';

afterEach(stopTeams);

async function makeKey(site: Site, scope: string, backend = 'demo'): Promise<string> {
  const made = await site.owner.hub('POST', `/backends/${backend}/api-keys`, { name: `${scope} key`, scope });
  expect(made.status, made.body).toBe(201);
  return (made.json() as { key: string }).key;
}

async function connect(site: Site, key: string, backend = 'demo'): Promise<Client> {
  const client = new Client({ name: 'team-mcp-test', version: '1.0.0' });
  const url = new URL(`http://127.0.0.1:${String(site.team.port)}/b/${backend}/__mcp`);
  await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${key}` } } }));
  return client;
}

interface Answer {
  isError: boolean;
  summary: string;
  data?: unknown;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  return { isError: result.isError === true, ...(JSON.parse(result.content[0]?.text ?? '{}') as Omit<Answer, 'isError'>) };
}

const toolNames = async (client: Client): Promise<string[]> => (await client.listTools()).tools.map((tool) => tool.name);

const INITIALIZE = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } });
const post = (site: Site, path: string, headers: Record<string, string>) =>
  rawCall(site.team.port, { method: 'POST', path, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: INITIALIZE });

describe('AC-G1: MCP in team mode, behind the backend\'s API keys', () => {
  it('gives an admin key the standard tools, and audits each change under the key', async () => {
    const site = await startSite();
    const client = await connect(site, await makeKey(site, 'admin'));
    const names = await toolNames(client);
    expect(names).toEqual(expect.arrayContaining(['status', 'list_endpoints', 'create_endpoint', 'update_endpoint']));
    // Standard: no deletes, no handler code, no outside hosts, and no tools that need this computer.
    for (const name of ['delete_endpoint', 'restore_snapshot', 'set_handler']) expect(names).not.toContain(name);

    const status = await call(client, 'status');
    expect(status.isError).toBe(false);
    expect(JSON.stringify(status.data)).toContain(`127.0.0.1:${String(site.team.port)}/b/demo`);

    const added = await call(client, 'create_endpoint', { endpoint: { id: 'hello', type: 'static', method: 'GET', path: '/hello', body: { hi: true } } });
    expect(added).toMatchObject({ isError: false, summary: 'Added hello.', undo: { snapshot: expect.any(String) } });
    const served = await rawCall(site.team.port, { path: '/b/demo/hello' });
    expect(served.status).toBe(200);

    const entries = site.team.audit.query({ backend: 'demo', limit: 100 }).entries;
    const write = entries.find((entry) => entry.action === 'POST /endpoints');
    expect(write?.actor.kind).toBe('key');
    expect(write?.status).toBe(200);
    // The Agent activity feed is left out in team mode, so no refused report shows in the audit log.
    expect(entries.some((entry) => entry.action === 'POST /mcp/activity')).toBe(false);
    await client.close();
  });

  it('gives a read-definition key the read-only tools, limited to what the key may read', async () => {
    const site = await startSite();
    const client = await connect(site, await makeKey(site, 'read-definition'));
    const names = await toolNames(client);
    expect(names).toContain('list_endpoints');
    expect(names).not.toContain('create_endpoint');
    const listed = await call(client, 'list_endpoints');
    expect(listed).toMatchObject({ isError: true, summary: 'This API key may only read the definition and the snapshot.' });
    await client.close();
  });

  it('refuses a missing key, another scope, another backend\'s key, a foreign Origin and a GET', async () => {
    const site = await startSite();
    expect((await site.owner.hub('POST', '/backends', { id: 'other', name: 'Other', preset: 'products' })).status).toBe(201);
    const admin = await makeKey(site, 'admin');
    const auth = (key: string): Record<string, string> => ({ authorization: `Bearer ${key}` });

    expect((await post(site, '/b/demo/__mcp', {})).status).toBe(401);
    expect((await post(site, '/b/demo/__mcp', auth(await makeKey(site, 'sessions')))).status).toBe(403);
    expect((await post(site, '/b/demo/__mcp', auth(await makeKey(site, 'admin', 'other')))).status).toBe(403);
    expect((await post(site, '/b/demo/__mcp', { ...auth(admin), origin: 'https://evil.example' })).status).toBe(403);
    expect((await rawCall(site.team.port, { path: '/b/demo/__mcp', headers: auth(admin) })).status).toBe(405);
    expect((await post(site, '/b/nope/__mcp', auth(admin))).status).toBe(404);
    const ok = await post(site, '/b/demo/__mcp', auth(admin));
    expect(ok.status, ok.body).toBe(200);
    expect(ok.headers['cache-control']).toBe('no-store');
  });

  it('lets the client narrow its own profile, never widen it', async () => {
    const site = await startSite();
    const key = await makeKey(site, 'admin');
    const client = new Client({ name: 'narrow', version: '1.0.0' });
    const url = new URL(`http://127.0.0.1:${String(site.team.port)}/b/demo/__mcp`);
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${key}`, 'x-tempo-mcp-profile': 'read-only' } } }));
    expect(await toolNames(client)).not.toContain('create_endpoint');
    await client.close();
    const wide = new Client({ name: 'wide', version: '1.0.0' });
    await wide.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${key}`, 'x-tempo-mcp-profile': 'full' } } }));
    expect(await toolNames(wide)).not.toContain('delete_endpoint');
    await wide.close();
  });
});
