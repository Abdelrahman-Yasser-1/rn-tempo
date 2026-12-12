import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { readOrCreateToken } from '../src/mcp/home.ts';
import { SETTINGS_FILE } from '../src/mcp/permissions.ts';
import { runMcpStdio } from '../src/mcp/stdio.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const spec = (paths: string[]): Record<string, unknown> => ({
  openapi: '3.0.3',
  info: { title: 'Pets', version: '1' },
  paths: Object.fromEntries(
    paths.map((path) => [path, { get: { operationId: `get${path.slice(1)}`, responses: { '200': { description: 'ok', content: { 'application/json': { example: [{ name: 'Rex' }] } } } } } }]),
  ),
});

const backendWithSpec = (name: string): BackendInput => ({
  name,
  https: false,
  endpoints: [{ id: 'spec-file', type: 'static', method: 'GET', path: '/spec.json', body: spec(['/pets']) }],
});

async function connect(home: string, url: string): Promise<Client> {
  const client = new Client({ name: 'mcp-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { authorization: `Bearer ${readOrCreateToken(home)}` } } }));
  return client;
}

async function setup(home: string, name: string): Promise<{ client: Client; dir: string; publicUrl: string }> {
  const { dir, backend, url } = await serve(backendWithSpec(name), { mcp: { dir: home } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  return { client: await connect(home, backend.mcp.url), dir, publicUrl: url };
}

interface Answer {
  isError: boolean;
  summary: string;
  data?: unknown;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
  const body = JSON.parse(result.content[0]?.text ?? '{}') as Omit<Answer, 'isError'>;
  return { isError: result.isError === true, ...body };
}

const standardHome = (): string => {
  const home = tempDir();
  writeFileSync(join(home, SETTINGS_FILE), JSON.stringify({ profile: 'standard' }));
  return home;
};

describe('AC-G2: OpenAPI sync and projects', () => {
  it('syncs an import from its address: a dry run first, then the change', async () => {
    const { client, publicUrl } = await setup(standardHome(), 'pets');
    expect(await call(client, 'sync_openapi')).toMatchObject({ isError: true, summary: expect.stringContaining('no import that came from an address') });

    expect((await call(client, 'import_openapi', { url: `${publicUrl}/spec.json` })).isError).toBe(false);
    expect((await fetch(`${publicUrl}/pets`)).status).toBe(200);
    expect((await fetch(`${publicUrl}/owners`)).status).toBe(404);

    // The API file grows a path.
    expect((await call(client, 'update_endpoint', { id: 'spec-file', changes: { body: spec(['/pets', '/owners']) } })).isError).toBe(false);

    const dry = await call(client, 'sync_openapi');
    expect(dry).toMatchObject({ isError: false, summary: expect.stringContaining('1 to add'), data: { source: `${publicUrl}/spec.json`, hash: expect.any(String) } });
    expect((await fetch(`${publicUrl}/owners`)).status).toBe(404);

    expect((await call(client, 'sync_openapi', { dry_run: false, expect_hash: 'stale' })).isError).toBe(true);
    const applied = await call(client, 'sync_openapi', { dry_run: false, expect_hash: (dry.data as { hash: string }).hash });
    expect(applied).toMatchObject({ isError: false, summary: `Synced ${publicUrl}/spec.json.` });
    expect((await fetch(`${publicUrl}/owners`)).status).toBe(200);

    expect(await call(client, 'sync_openapi', { source: 'https://example.com/other.json' })).toMatchObject({ isError: true, summary: expect.stringContaining(`${publicUrl}/spec.json`) });
  });

  it('lists the backends that serve MCP on this computer and marks the current one', async () => {
    const home = standardHome();
    const first = await setup(home, 'first');
    const second = await setup(home, 'second');
    const listed = await call(first.client, 'list_projects');
    expect(listed.summary).toBe('2 backend(s) serve MCP on this computer.');
    const rows = listed.data as { name: string; folder: string; mcpUrl: string; current: boolean }[];
    expect(rows.map((row) => [row.name, row.current])).toEqual([
      ['first', true],
      ['second', false],
    ]);
    expect(rows[1]?.folder).toBe(second.dir);
    const other = await connect(home, rows[1]?.mcpUrl ?? '');
    expect((await call(other, 'status')).summary).toContain('second');
  });

  it('switch_project gives another backend\'s address over HTTP and refuses unknown names', async () => {
    const home = standardHome();
    const first = await setup(home, 'first');
    const second = await setup(home, 'second');
    expect(await call(first.client, 'switch_project', { backend: 'first' })).toMatchObject({ isError: false, summary: 'This server already controls first.', data: { current: true } });
    const moved = await call(first.client, 'switch_project', { backend: second.dir });
    expect(moved).toMatchObject({ isError: false, summary: expect.stringMatching(/^To work on second, connect to http:\/\/127\.0\.0\.1:\d+\/mcp with the same token\.$/), data: { name: 'second', current: false } });
    // The HTTP endpoint stays on its own backend.
    expect((await call(first.client, 'status')).summary).toContain('first');
    expect(await call(first.client, 'switch_project', { backend: 'nope' })).toMatchObject({ isError: true, summary: expect.stringContaining('Running: first, second') });
  });

  it('switch_project moves a stdio session to the other backend', async () => {
    const home = standardHome();
    await setup(home, 'first');
    await setup(home, 'second');
    const pipes = stdioPipes();
    const session = await runMcpStdio({ home, backend: 'first', stdin: pipes.stdin, stdout: pipes.stdout });
    await pipes.ask({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'stdio-test', version: '1.0.0' } } });
    const status = async (id: number): Promise<string> => summaryOf(await pipes.ask({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'status', arguments: {} } }));
    expect(await status(2)).toContain('first');
    const switched = await pipes.ask({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'switch_project', arguments: { backend: 'second' } } });
    expect(summaryOf(switched)).toBe('This session now drives second.');
    await expect.poll(() => pipes.notices).toContain('notifications/tools/list_changed');
    expect(session.name).toBe('second');
    expect(await status(4)).toContain('second');
    await session.close();
  });
});

const summaryOf = (message: Record<string, unknown>): string => {
  const result = message.result as { content: { text: string }[] };
  return (JSON.parse(result.content[0]?.text ?? '{}') as { summary: string }).summary;
};

/** Sends JSON-RPC lines into a stdio session and collects the answers and the notifications it writes back. */
function stdioPipes(): { stdin: PassThrough; stdout: PassThrough; notices: string[]; ask: (message: object) => Promise<Record<string, unknown>> } {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const notices: string[] = [];
  let buffer = '';
  const waiting = new Map<unknown, (value: Record<string, unknown>) => void>();
  stdout.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    let index = buffer.indexOf('\n');
    while (index >= 0) {
      const message = JSON.parse(buffer.slice(0, index)) as Record<string, unknown>;
      buffer = buffer.slice(index + 1);
      if (message.id === undefined && typeof message.method === 'string') notices.push(message.method);
      else waiting.get(message.id)?.(message);
      index = buffer.indexOf('\n');
    }
  });
  const ask = (message: object): Promise<Record<string, unknown>> =>
    new Promise((resolve) => {
      waiting.set((message as { id: unknown }).id, resolve);
      stdin.write(`${JSON.stringify(message)}\n`);
    });
  return { stdin, stdout, notices, ask };
}
