import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { readOrCreateToken } from '../src/mcp/home.ts';
import { SETTINGS_FILE } from '../src/mcp/permissions.ts';
import { handlerFileName } from '../src/mcp/tools-definition.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const SHOP: BackendInput = {
  name: 'shop',
  https: false,
  endpoints: [{ id: 'list-products', type: 'static', method: 'GET', path: '/products', body: [{ id: 1 }], scenarios: { empty: { status: 200, body: [] } } }],
};

const OPENAPI = JSON.stringify({
  openapi: '3.0.3',
  info: { title: 'Pets', version: '1' },
  paths: { '/pets': { get: { operationId: 'listPets', responses: { '200': { description: 'ok', content: { 'application/json': { example: [{ name: 'Rex' }] } } } } } } },
});

async function setup(profile: 'standard' | 'full'): Promise<{ client: Client; dir: string; publicUrl: string }> {
  const home = tempDir();
  writeFileSync(join(home, SETTINGS_FILE), JSON.stringify({ profile }));
  const { dir, backend, url } = await serve(SHOP, { mcp: { dir: home } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  const client = new Client({ name: 'mcp-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(backend.mcp.url), { requestInit: { headers: { authorization: `Bearer ${readOrCreateToken(home)}` } } }));
  return { client, dir, publicUrl: url };
}

interface Answer {
  isError: boolean;
  summary: string;
  data?: unknown;
  undo?: { snapshot: string };
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  const body = JSON.parse(result.content[0]?.text ?? '{}') as Omit<Answer, 'isError'>;
  return { isError: result.isError === true, ...body };
}

const HELLO = "export default async function () {\n  return { status: 200, body: { hello: 'one' } };\n}\n";

describe('AC-G2: definition tools', () => {
  it('hides the destructive and handler tools from the standard profile', async () => {
    const { client } = await setup('standard');
    const names = (await client.listTools()).tools.map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(['get_endpoint', 'create_endpoint', 'update_endpoint', 'reset_scenarios', 'export_openapi', 'preview_openapi_import', 'import_openapi', 'list_snapshots', 'create_snapshot', 'get_docs']));
    for (const hidden of ['delete_endpoint', 'restore_snapshot', 'set_handler']) expect(names).not.toContain(hidden);
  });

  it('documents backend.json by topic and endpoint type', async () => {
    const { client } = await setup('standard');
    const topics = await call(client, 'get_docs');
    expect(topics.data).toMatchObject({ topics: expect.arrayContaining(['endpoints', 'collections']), endpointTypes: expect.arrayContaining(['crud', 'static', 'handler']) });
    const handler = await call(client, 'get_docs', { topic: 'endpoints', endpoint_type: 'handler' });
    expect(JSON.stringify(handler.data)).toContain('timeoutMs');
    expect((await call(client, 'get_docs', { topic: 'endpoints', endpoint_type: 'grpc' })).isError).toBe(true);
    expect((await call(client, 'get_docs', { topic: 'nope' })).isError).toBe(true);
  });

  it('creates, reads and changes endpoints, checking the shape first', async () => {
    const { client, publicUrl } = await setup('standard');
    const bad = await call(client, 'create_endpoint', { endpoint: { id: 'x', type: 'static', method: 'FETCH', path: '/x' }, dry_run: true });
    expect(bad.data).toMatchObject({ valid: false });
    expect((await call(client, 'list_endpoints')).data).toHaveLength(1);

    const created = await call(client, 'create_endpoint', { endpoint: { id: 'health', type: 'static', method: 'GET', path: '/health', body: { ok: true } } });
    expect(created.isError).toBe(false);
    expect(created.undo?.snapshot).toEqual(expect.any(String));
    expect(await (await fetch(`${publicUrl}/health`)).json()).toEqual({ ok: true });

    const changed = await call(client, 'update_endpoint', { id: 'health', changes: { path: '/healthz', summary: 'Liveness' } });
    expect(changed.data).toMatchObject({ changed: ['path', 'summary'], before: { path: '/health', summary: null } });
    expect((await fetch(`${publicUrl}/healthz`)).status).toBe(200);
    const removed = await call(client, 'update_endpoint', { id: 'health', changes: { summary: null } });
    expect(removed.data).toMatchObject({ changed: ['summary'] });
    expect((await call(client, 'get_endpoint', { id: 'health' })).data).not.toHaveProperty('summary');

    expect((await call(client, 'update_endpoint', { id: 'health', changes: { method: 'FETCH' } })).isError).toBe(true);
    expect((await call(client, 'get_endpoint', { id: 'nope' })).isError).toBe(true);
  });

  it('writes a handler, refuses unsafe names, and reloads a replaced file', async () => {
    const { client, dir, publicUrl } = await setup('full');
    expect((await call(client, 'set_handler', { name: '../evil.js', code: HELLO })).isError).toBe(true);
    expect((await call(client, 'set_handler', { name: 'run.sh', code: HELLO })).isError).toBe(true);
    const written = await call(client, 'set_handler', { name: 'hello.js', code: HELLO });
    expect(written).toMatchObject({ isError: false, data: { file: 'handlers/hello.js' } });
    expect(readFileSync(join(dir, 'handlers', 'hello.js'), 'utf8')).toBe(HELLO);
    await call(client, 'create_endpoint', { endpoint: { id: 'hello', type: 'handler', method: 'GET', path: '/hello', file: 'handlers/hello.js' } });
    expect(await (await fetch(`${publicUrl}/hello`)).json()).toEqual({ hello: 'one' });

    expect((await call(client, 'set_handler', { name: 'hello.js', code: HELLO.replace('one', 'two') })).summary).toContain('already exists');
    expect((await call(client, 'set_handler', { name: 'hello.js', code: HELLO.replace('one', 'two'), overwrite: true })).summary).toBe('Replaced handlers/hello.js.');
    let answer: unknown;
    for (let tries = 0; tries < 50; tries += 1) {
      answer = await (await fetch(`${publicUrl}/hello`)).json();
      if (JSON.stringify(answer).includes('two')) break;
      await new Promise((done) => setTimeout(done, 100));
    }
    expect(answer).toEqual({ hello: 'two' });
    expect(existsSync(join(dir, 'handlers', `.hello.js.${String(process.pid)}.tmp`))).toBe(false);
  });

  it('deletes only with confirm, and a restore brings the endpoint back', async () => {
    const { client, publicUrl } = await setup('full');
    const refused = (await client.callTool({ name: 'delete_endpoint', arguments: { id: 'list-products' } })) as { isError?: boolean };
    expect(refused.isError).toBe(true);
    const deleted = await call(client, 'delete_endpoint', { id: 'list-products', confirm: true });
    expect(deleted.isError).toBe(false);
    expect((await fetch(`${publicUrl}/products`)).status).toBe(404);
    const snapshot = deleted.undo?.snapshot ?? '';
    const listed = (await call(client, 'list_snapshots')).data as { id: string; automatic: boolean }[];
    expect(listed.find((entry) => entry.id === snapshot)?.automatic).toBe(true);

    const restored = await call(client, 'restore_snapshot', { id: snapshot, confirm: true });
    expect(restored.isError).toBe(false);
    expect(restored.undo?.snapshot).toEqual(expect.any(String));
    expect(restored.undo?.snapshot).not.toBe(snapshot);
    expect((await fetch(`${publicUrl}/products`)).status).toBe(200);

    const named = await call(client, 'create_snapshot', { name: 'Before the demo' });
    expect(named).toMatchObject({ isError: false, data: { name: 'Before the demo', automatic: false } });
    expect(named.undo).toBeUndefined();
  });

  it('switches scenarios back, and exports and imports OpenAPI', async () => {
    const { client, publicUrl } = await setup('standard');
    await call(client, 'set_active_scenario', { endpoint: 'list-products', scenario: 'empty' });
    expect(await (await fetch(`${publicUrl}/products`)).json()).toEqual([]);
    await call(client, 'reset_scenarios');
    expect(await (await fetch(`${publicUrl}/products`)).json()).toEqual([{ id: 1 }]);

    const exported = await call(client, 'export_openapi');
    expect(exported.data).toMatchObject({ paths: { '/products': expect.any(Object) } });

    const preview = await call(client, 'preview_openapi_import', { text: OPENAPI, name: 'pets.json' });
    expect(preview).toMatchObject({ isError: false, data: { total: 1, hash: expect.any(String) } });
    const imported = await call(client, 'import_openapi', { text: OPENAPI, name: 'pets.json', expect_hash: (preview.data as { hash: string }).hash });
    expect(imported.isError).toBe(false);
    expect((await fetch(`${publicUrl}/pets`)).status).toBe(200);
    expect((await call(client, 'import_openapi', { text: OPENAPI, name: 'pets.json', expect_hash: 'stale' })).isError).toBe(true);
  });

  it('downloads an import only from allowed addresses', async () => {
    const standard = await setup('standard');
    const outside = await call(standard.client, 'preview_openapi_import', { url: 'https://example.com/openapi.json' });
    expect(outside).toMatchObject({ isError: true, summary: expect.stringContaining('full profile') });
    expect((await call(standard.client, 'preview_openapi_import', { text: OPENAPI, url: 'https://example.com/a' })).isError).toBe(true);
    const full = await setup('full');
    const lan = await call(full.client, 'preview_openapi_import', { url: 'http://10.0.0.1/openapi.json' });
    expect(lan.isError).toBe(true);
  });

  it('accepts only plain handler names', () => {
    for (const ok of ['hello.js', 'a_b-c.mjs', 'x.cjs']) expect(handlerFileName(ok)).toBe(true);
    for (const bad of ['.js', 'a/b.js', '../a.js', 'a.ts', 'a..b.js', `${'x'.repeat(65)}.js`]) expect(handlerFileName(bad)).toBe(false);
  });
});
