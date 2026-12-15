import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { readOrCreateToken } from '../src/mcp/home.ts';
import { allows, PROFILE_SCOPES, permissionsFor, SETTINGS_FILE, type McpProfile } from '../src/mcp/permissions.ts';
import { MCP_TOOLS, type ToolScope } from '../src/mcp/tools.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const CLI = resolve(import.meta.dirname, '../src/cli.ts');

const SHOP: BackendInput = {
  name: 'shop',
  https: false,
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string', required: true }], seed: [{ title: 'Lamp' }] }],
  endpoints: [{ id: 'hello', type: 'static', method: 'GET', path: '/hello', body: { hello: 'world' } }],
};

const PROFILES: readonly McpProfile[] = ['read-only', 'standard', 'full'];

async function connect(profile: McpProfile): Promise<{ client: Client; publicUrl: string }> {
  const home = tempDir();
  writeFileSync(join(home, SETTINGS_FILE), JSON.stringify({ profile }));
  const { backend, url } = await serve(SHOP, { mcp: { dir: home } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  const client = new Client({ name: 'mcp-contract', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(backend.mcp.url), { requestInit: { headers: { authorization: `Bearer ${readOrCreateToken(home)}` } } }));
  return { client, publicUrl: url };
}

interface Answer {
  isError: boolean;
  summary: string;
  data?: unknown;
  undo?: { snapshot: string };
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  const text = result.content[0]?.text ?? '{}';
  if (!text.startsWith('{')) return { isError: result.isError === true, summary: text };
  return { isError: result.isError === true, ...(JSON.parse(text) as Omit<Answer, 'isError'>) };
}

const scopeOf = (name: string): ToolScope => {
  const tool = MCP_TOOLS.find((candidate) => candidate.name === name);
  if (tool === undefined) throw new Error(`no tool ${name}`);
  return tool.scope;
};

interface ListedTool {
  name: string;
  title?: string;
  description?: string;
  annotations?: Record<string, unknown>;
  inputSchema: { type: string; properties?: Record<string, { const?: unknown }>; required?: string[] };
}

describe('AC-G5: the MCP tool contract', () => {
  it('keeps every tool name, scope, annotation and input schema as recorded', async () => {
    const { client } = await connect('full');
    const { tools } = (await client.listTools()) as { tools: ListedTool[] };
    expect(tools.map((tool) => tool.name)).toEqual(MCP_TOOLS.map((tool) => tool.name));
    const contract = tools.map((tool) => ({ name: tool.name, scope: scopeOf(tool.name), title: tool.title, annotations: tool.annotations, inputSchema: tool.inputSchema }));
    // A change here changes what agents see. Update the file on purpose (vitest -u) and say so in the PR.
    await expect(`${JSON.stringify(contract, null, 2)}\n`).toMatchFileSnapshot('./fixtures/mcp-tools.contract.json');
    await client.close();
  });

  it('describes every tool the same way', async () => {
    const { client } = await connect('full');
    const { tools } = (await client.listTools()) as { tools: ListedTool[] };
    const names = new Set<string>();
    for (const tool of tools) {
      const scope = scopeOf(tool.name);
      expect(names.has(tool.name), tool.name).toBe(false);
      names.add(tool.name);
      expect(tool.name, tool.name).toMatch(/^[a-z][a-z0-9_]{1,63}$/);
      expect(tool.title, tool.name).toBeTruthy();
      expect((tool.description ?? '').length, tool.name).toBeGreaterThan(20);
      expect((tool.description ?? '').length, tool.name).toBeLessThanOrEqual(1024);
      expect(tool.inputSchema.type, tool.name).toBe('object');
      expect(tool.annotations, tool.name).toMatchObject({
        readOnlyHint: scope === 'read',
        destructiveHint: scope === 'destructive',
        openWorldHint: scope === 'external-http',
      });
      if (scope === 'destructive') {
        expect(tool.inputSchema.required, `${tool.name} needs confirm`).toContain('confirm');
        expect(tool.inputSchema.properties?.confirm?.const, tool.name).toBe(true);
      }
    }
    await client.close();
  });
});

describe('AC-G5: permission denials', () => {
  it('lists exactly the tools each profile allows', async () => {
    for (const profile of PROFILES) {
      const { client } = await connect(profile);
      const listed = (await client.listTools()).tools.map((tool) => tool.name);
      expect(listed, profile).toEqual(MCP_TOOLS.filter((tool) => allows(permissionsFor(profile, []), tool)).map((tool) => tool.name));
      for (const name of listed) expect(PROFILE_SCOPES[profile], `${profile} lists ${name}`).toContain(scopeOf(name));
      await client.close();
    }
  });

  it('refuses a call to a tool outside the profile, and changes nothing', async () => {
    const { client, publicUrl } = await connect('read-only');
    const refused = [
      await call(client, 'update_record', { collection: 'products', id: 1, changes: { title: 'Desk' } }),
      await call(client, 'set_active_scenario', { endpoint_id: 'hello', scenario: 'missing' }),
      await call(client, 'delete_endpoint', { id: 'hello', confirm: true }),
      await call(client, 'set_handler', { name: 'x.js', code: 'export default () => ({})' }),
      await call(client, 'send_push', { platform: 'fcm', token: 'a'.repeat(40) }),
    ];
    for (const answer of refused) expect(answer.isError).toBe(true);
    expect((await call(client, 'get_record', { collection: 'products', id: 1 })).data).toMatchObject({ data: { title: 'Lamp' } });
    expect((await fetch(`${publicUrl}/hello`)).status).toBe(200);
    await client.close();
  });
});

describe('AC-G5: snapshot and undo', () => {
  it('saves one snapshot for a batch across tool groups, and restoring it undoes all of them', async () => {
    const { client, publicUrl } = await connect('full');
    const changes = [
      await call(client, 'update_record', { collection: 'products', id: 1, changes: { title: 'Desk' } }),
      await call(client, 'create_endpoint', { endpoint: { id: 'bye', type: 'static', method: 'GET', path: '/bye', body: { bye: true } } }),
      await call(client, 'set_faults', { endpoint_id: 'hello', faults: { failureRate: 1, failureStatus: 503 } }),
    ];
    for (const change of changes) expect(change.isError, change.summary).toBe(false);
    const snapshot = changes[0]?.undo?.snapshot;
    expect(snapshot).toEqual(expect.any(String));
    for (const change of changes) expect(change.undo?.snapshot).toBe(snapshot);
    expect((await fetch(`${publicUrl}/hello`)).status).toBe(503);

    const read = await call(client, 'list_endpoints');
    expect(read.undo).toBeUndefined();

    const restored = await call(client, 'restore_snapshot', { id: snapshot, confirm: true });
    expect(restored.isError, restored.summary).toBe(false);
    expect(restored.undo?.snapshot).toEqual(expect.any(String));
    expect(restored.undo?.snapshot).not.toBe(snapshot);
    expect((await call(client, 'get_record', { collection: 'products', id: 1 })).data).toMatchObject({ data: { title: 'Lamp' } });
    expect((await fetch(`${publicUrl}/bye`)).status).toBe(404);
    expect((await fetch(`${publicUrl}/hello`)).status).toBe(200);
    await client.close();
  });
});

describe('AC-G5: a real MCP client over stdio', () => {
  it('starts the mcp command headless for a folder, lists tools and calls one', async () => {
    const { dir } = await serve(SHOP);
    await stopAll();
    const home = tempDir();
    const transport = new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp', dir], env: { ...process.env, HOME: home, USERPROFILE: home } as Record<string, string>, stderr: 'pipe' });
    const client = new Client({ name: 'mcp-smoke', version: '1.0.0' });
    await client.connect(transport);
    try {
      const listed = (await client.listTools()).tools.map((tool) => tool.name);
      expect(listed).toContain('status');
      expect(listed).not.toContain('update_record');
      expect(listed).not.toContain('delete_endpoint');
      const status = await call(client, 'status');
      expect(status).toMatchObject({ isError: false, data: { name: 'shop' } });
      const records = await call(client, 'query_records', { collection: 'products' });
      expect(records.data).toMatchObject({ untrusted: true, data: { total: 1 } });
    } finally {
      await client.close();
    }
  }, 30_000);
});
