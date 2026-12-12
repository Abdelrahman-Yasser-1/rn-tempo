import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { crudEndpoints } from '../src/presets.ts';
import { readOrCreateToken } from '../src/mcp/home.ts';
import { SETTINGS_FILE } from '../src/mcp/permissions.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

// Test passwords are built at runtime so no literal in the repository looks like a secret.
const PASSWORD = ['test', 'only', 'pw'].join('-');

const SHOP: BackendInput = {
  name: 'shop',
  https: false,
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string', required: true }, { name: 'price', type: 'number' }], seed: [{ title: 'Lamp', price: 10 }, { title: 'Desk', price: 90 }] }],
  contentTypes: [{ name: 'article', label: 'Article', fields: [{ name: 'title', type: 'string', required: true }] }],
  auth: { seedUsers: [{ username: 'emma', password: PASSWORD }] },
  endpoints: [
    ...(crudEndpoints('products', { basePath: '/products' }) as NonNullable<BackendInput['endpoints']>),
    { id: 'me', type: 'auth', action: 'me', method: 'GET', path: '/auth/me', auth: 'bearer' },
  ] as NonNullable<BackendInput['endpoints']>,
};

async function setup(profile: 'standard' | 'full'): Promise<{ client: Client; publicUrl: string }> {
  const home = tempDir();
  writeFileSync(join(home, SETTINGS_FILE), JSON.stringify({ profile }));
  const { backend, url } = await serve(SHOP, { mcp: { dir: home } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  const client = new Client({ name: 'mcp-test', version: '1.0.0' });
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
  // The SDK answers arguments that break the input schema with plain text, not the tool's JSON.
  if (!text.startsWith('{')) return { isError: result.isError === true, summary: text };
  return { isError: result.isError === true, ...(JSON.parse(text) as Omit<Answer, 'isError'>) };
}

/** The data inside an untrusted wrapper, after checking the wrapper is there. */
function inner<T>(answer: Answer, source: string): T {
  expect(answer.data).toMatchObject({ untrusted: true, source: expect.stringContaining(source) });
  return (answer.data as { data: T }).data;
}

describe('AC-G2: data, user, content and log tools', () => {
  it('reads records as untrusted data, a page at a time', async () => {
    const { client } = await setup('standard');
    const collections = await call(client, 'list_collections');
    expect(collections.data).toEqual([expect.objectContaining({ name: 'products', rows: 2 })]);
    const first = await call(client, 'query_records', { collection: 'products', sort: '-price', limit: 1 });
    expect(first.summary).toContain('pass skip 1 for more');
    expect(inner<{ rows: { title: string }[]; total: number }>(first, 'records of products')).toMatchObject({ rows: [{ title: 'Desk' }], total: 2 });
    const found = inner<{ rows: unknown[] }>(await call(client, 'query_records', { collection: 'products', search: 'lam' }), 'records');
    expect(found.rows).toHaveLength(1);
    expect(inner(await call(client, 'get_record', { collection: 'products', id: 1 }), 'a record')).toMatchObject({ title: 'Lamp' });
    expect((await call(client, 'query_records', { collection: 'nope' })).isError).toBe(true);
  });

  it('changes records and refuses values that break the fields', async () => {
    const { client, publicUrl } = await setup('standard');
    const changed = await call(client, 'update_record', { collection: 'products', id: '1', changes: { price: 12 } });
    expect(changed).toMatchObject({ isError: false, data: { title: 'Lamp', price: 12 }, undo: { snapshot: expect.any(String) } });
    expect((await call(client, 'update_record', { collection: 'products', id: 1, changes: { price: 'free' } })).isError).toBe(true);
    expect((await call(client, 'update_record', { collection: 'products', id: 1, changes: { title: 'Lamp 2' }, replace: true })).data).toMatchObject({ title: 'Lamp 2', price: null });
    expect(await (await fetch(`${publicUrl}/products/1`)).json()).toMatchObject({ title: 'Lamp 2' });
  });

  it('deletes records and resets data only in the full profile, with confirm', async () => {
    const standard = await setup('standard');
    const names = (await standard.client.listTools()).tools.map((tool) => tool.name);
    expect(names).not.toContain('delete_record');
    expect(names).not.toContain('reset_data');

    const { client } = await setup('full');
    const refused = (await client.callTool({ name: 'delete_record', arguments: { collection: 'products', id: 1 } })) as { isError?: boolean };
    expect(refused.isError).toBe(true);
    expect((await call(client, 'delete_record', { collection: 'products', id: 1, confirm: true })).isError).toBe(false);
    expect((await call(client, 'list_collections')).data).toEqual([expect.objectContaining({ rows: 1 })]);
    const reset = await call(client, 'reset_data', { confirm: true });
    expect(reset).toMatchObject({ isError: false, data: { rows: { products: 2 } }, undo: { snapshot: expect.any(String) } });
    expect((await call(client, 'list_collections')).data).toEqual([expect.objectContaining({ rows: 2 })]);
  });

  it('adds app users and issues a test token that signs in', async () => {
    const { client, publicUrl } = await setup('standard');
    const added = await call(client, 'create_app_user', { username: 'sam', password: PASSWORD, profile: { email: 'sam@example.com' } });
    expect(added).toMatchObject({ isError: false, data: { username: 'sam' } });
    const users = inner<{ users: { id: number; username: string }[]; total: number }>(await call(client, 'list_users', { search: 'sam' }), 'app users');
    expect(users.users.map((user) => user.username)).toEqual(['sam']);
    expect(JSON.stringify(users)).not.toContain(PASSWORD);

    const issued = await call(client, 'issue_token', { user: users.users[0]?.id });
    expect(issued.undo).toBeUndefined();
    const { accessToken } = issued.data as { accessToken: string };
    const me = await fetch(`${publicUrl}/auth/me`, { headers: { authorization: `Bearer ${accessToken}` } });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ username: 'sam' });
  });

  it('writes, publishes and reads content entries', async () => {
    const { client } = await setup('standard');
    expect((await call(client, 'list_content_types')).data).toEqual([expect.objectContaining({ name: 'article' })]);
    expect((await call(client, 'upsert_entry', { values: { title: 'x' } })).isError).toBe(true);
    const made = await call(client, 'upsert_entry', { type: 'article', slug: 'hello', values: { en: { title: 'Hello' } } });
    expect(made.isError).toBe(false);
    const id = (made.data as { id: number }).id;
    const saved = await call(client, 'upsert_entry', { id, values: { en: { title: 'Hello again' } } });
    expect(saved.summary).toContain('Saved entry');
    expect(inner<{ total: number }>(await call(client, 'get_entries', { status: 'published' }), 'content entries').total).toBe(0);
    expect((await call(client, 'publish_entry', { id })).isError).toBe(false);
    const published = inner<{ items: unknown[]; total: number }>(await call(client, 'get_entries', { type: 'article', status: 'published' }), 'content entries');
    expect(published.total).toBe(1);
    expect((await call(client, 'publish_entry', { id, publish: false })).summary).toContain('draft again');
  });

  it('reads one request in full and checks the requests an app sent', async () => {
    const { client, publicUrl } = await setup('standard');
    const auth = ['Bearer', 'x'.repeat(24)].join(' ');
    await fetch(`${publicUrl}/products`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: auth }, body: JSON.stringify({ title: 'Chair', price: 40 }) });
    await fetch(`${publicUrl}/products?limit=1`);
    const logs = inner<{ id: number; method: string }[]>(await call(client, 'get_logs'), 'request log');
    const post = logs.find((row) => row.method === 'POST');
    if (post === undefined) throw new Error('no POST in the log');

    const entry = await call(client, 'get_log_entry', { id: post.id });
    const detail = inner<{ request: { headers: Record<string, string>; body: unknown }; matchedBy?: unknown }>(entry, 'request log');
    expect(detail.request.body).toEqual({ title: 'Chair', price: 40 });
    expect(JSON.stringify(detail)).not.toContain('x'.repeat(24));
    expect(detail.matchedBy).toBeDefined();
    expect((await call(client, 'get_log_entry', { id: 9999 })).isError).toBe(true);

    const met = await call(client, 'assert_request_received', { expectations: [{ method: 'POST', path: '/products', body: { title: 'Chair' }, count: 1 }] });
    expect(met.summary).toBe('All 1 expectation(s) met.');
    expect(inner(met, 'request log check')).toMatchObject({ ok: true });
    const missed = await call(client, 'assert_request_received', { expectations: [{ method: 'POST', path: '/products', body: { title: 'Sofa' } }] });
    expect(missed.summary).toBe('1 of 1 expectation(s) not met.');
    const since = await call(client, 'assert_request_received', { expectations: [{ method: 'POST', path: '/products', count: 0 }], after: post.id });
    expect(since.summary).toContain('met');
    expect((await call(client, 'assert_request_received', { expectations: [{ path: 'products' }] })).isError).toBe(true);
  });
});
