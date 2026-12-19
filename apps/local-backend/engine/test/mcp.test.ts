import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';

import { startBackend } from '../src/app.ts';
import { listRunning, readOrCreateToken, recordRunning } from '../src/mcp/home.ts';
import { AgentRegistry } from '../src/mcp/agents.ts';
import { loopbackOrigin } from '../src/mcp/http.ts';
import { chooseBackend, runMcpStdio } from '../src/mcp/stdio.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const SHOP: BackendInput = {
  name: 'shop',
  https: false,
  endpoints: [{ id: 'list-products', type: 'static', method: 'GET', path: '/products', body: [], scenarios: { empty: { status: 200 } } }],
};

async function mcpBackend(): Promise<{ home: string; url: string; token: string; dir: string; publicUrl: string }> {
  const home = tempDir();
  const { dir, backend, url: publicUrl } = await serve(SHOP, { mcp: { dir: home, profile: 'standard' } });
  if (backend.mcp === undefined) throw new Error('no MCP endpoint');
  return { home, url: backend.mcp.url, token: readOrCreateToken(home), dir, publicUrl };
}

async function connect(url: string, token: string): Promise<Client> {
  const client = new Client({ name: 'mcp-test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
  return client;
}

const post = (url: string, headers: Record<string, string>, body = '{"jsonrpc":"2.0","id":1,"method":"ping"}'): Promise<Response> =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body });

const textOf = (result: unknown): Record<string, unknown> => {
  const content = (result as { content: { type: string; text: string }[] }).content;
  return JSON.parse(content[0]?.text ?? '{}') as Record<string, unknown>;
};

describe('the per-install token', () => {
  it('is made once, readable by the owner only, and replaced when the file holds something else', () => {
    const home = tempDir();
    const token = readOrCreateToken(home);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(readOrCreateToken(home)).toBe(token);
    if (process.platform !== 'win32') expect(statSync(join(home, 'token')).mode & 0o777).toBe(0o600);
    writeFileSync(join(home, 'token'), 'not a token');
    const next = readOrCreateToken(home);
    expect(next).not.toBe(token);
    expect(readFileSync(join(home, 'token'), 'utf8').trim()).toBe(next);
  });
});

describe('running records', () => {
  it('lists live backends and drops the records of processes that are gone', () => {
    const home = tempDir();
    const gone = spawnSync(process.execPath, ['-e', '']).pid;
    recordRunning(home, { name: 'old', dir: '/old', url: 'http://127.0.0.1:1/mcp', pid: gone, startedAt: '2026-01-01T00:00:00.000Z' });
    const forget = recordRunning(home, { name: 'live', dir: '/live', url: 'http://127.0.0.1:2/mcp', pid: process.pid, startedAt: '2026-01-01T00:00:00.000Z' });
    expect(listRunning(home).map((record) => record.name)).toEqual(['live']);
    forget();
    expect(listRunning(home)).toEqual([]);
  });

  it('chooses the only backend, the named one, or none for a folder that is not running', () => {
    const a = { name: 'a', dir: '/a', url: 'http://127.0.0.1:1/mcp', pid: 1, startedAt: '' };
    const b = { name: 'b', dir: '/b', url: 'http://127.0.0.1:2/mcp', pid: 2, startedAt: '' };
    expect(chooseBackend([a], {})).toBe(a);
    expect(chooseBackend([a, b], { backend: 'b' })).toBe(b);
    expect(chooseBackend([a, b], { dir: '/c' })).toBeUndefined();
    expect(() => chooseBackend([a, b], {})).toThrow(/--backend/);
    expect(() => chooseBackend([], {})).toThrow(/No backend is running/);
    expect(() => chooseBackend([a], { backend: 'zzz' })).toThrow(/No running backend called "zzz"/);
  });
});

describe('Streamable HTTP endpoint', () => {
  it('is off unless asked for', async () => {
    const { backend } = await serve(SHOP);
    expect(backend.mcp).toBeUndefined();
  });

  it('AC-G1: a real MCP client lists annotated tools and reads the status', async () => {
    const { url, token, home, dir, publicUrl } = await mcpBackend();
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    expect(listRunning(home)).toEqual([expect.objectContaining({ name: 'shop', dir, url })]);
    const client = await connect(url, token);
    const { tools } = await client.listTools();
    const status = tools.find((tool) => tool.name === 'status');
    expect(status?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    const answer = textOf(await client.callTool({ name: 'status', arguments: {} }));
    expect(answer.summary).toBe(`shop runs at ${publicUrl}.`);
    const endpoints = textOf(await client.callTool({ name: 'list_endpoints', arguments: {} }));
    expect(endpoints).toEqual({ summary: '1 endpoint.', data: [{ id: 'list-products', method: 'GET', path: '/products', scenarios: ['empty'], handler: false }] });
    await client.close();
  });

  it('AC-G1: refuses a missing or wrong token, a foreign Origin or Host, GET and other paths', async () => {
    const { url, token } = await mcpBackend();
    const wrong = '0'.repeat(64);
    expect((await post(url, {})).status).toBe(401);
    expect((await post(url, { authorization: `Bearer ${wrong}` })).status).toBe(401);
    expect((await post(url, { authorization: `Bearer ${token}`, origin: 'https://evil.example' })).status).toBe(403);
    expect((await post(url, { authorization: `Bearer ${token}`, origin: 'http://localhost:6274' })).status).toBe(200);
    expect((await fetch(url, { headers: { authorization: `Bearer ${token}` } })).status).toBe(405);
    expect((await post(url.replace('/mcp', '/other'), { authorization: `Bearer ${token}` })).status).toBe(404);
    const rebound = await new Promise<number>((resolve, reject) => {
      const target = new URL(url);
      import('node:http')
        .then(({ request }) => {
          const req = request({ host: '127.0.0.1', port: target.port, path: '/mcp', method: 'POST', headers: { host: 'evil.example', authorization: `Bearer ${token}`, 'content-type': 'application/json' } }, (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          });
          req.on('error', reject);
          req.end('{}');
        })
        .catch(reject);
    });
    expect(rebound).toBe(403);
  });

  it('never answers on the public port', async () => {
    const home = tempDir();
    const { backend, url } = await serve(SHOP, { mcp: { dir: home } });
    expect(backend.mcp).toBeDefined();
    expect((await post(`${url}/mcp`, { authorization: `Bearer ${readOrCreateToken(home)}` })).status).toBe(404);
  });

  it('keeps the port of the last run', async () => {
    const home = tempDir();
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(SHOP));
    const first = await startBackend(dir, { port: 0, host: '127.0.0.1', https: false, mcp: { dir: home } });
    const url = first.mcp?.url;
    await first.stop();
    expect(listRunning(home)).toEqual([]);
    const second = await startBackend(dir, { port: 0, host: '127.0.0.1', https: false, mcp: { dir: home } });
    expect(second.mcp?.url).toBe(url);
    await second.stop();
  });

  it('only allows loopback origins', () => {
    expect(loopbackOrigin('http://localhost:6274')).toBe(true);
    expect(loopbackOrigin('http://127.0.0.1')).toBe(true);
    expect(loopbackOrigin('http://localhost.evil.example')).toBe(false);
    expect(loopbackOrigin('null')).toBe(false);
  });
});

/** Sends JSON-RPC lines into a stdio session and collects the lines it writes back. */
function stdioPipes(): { stdin: PassThrough; stdout: PassThrough; ask: (message: object) => Promise<Record<string, unknown>> } {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  let buffer = '';
  const waiting = new Map<unknown, (value: Record<string, unknown>) => void>();
  stdout.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    let index = buffer.indexOf('\n');
    while (index >= 0) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      const message = JSON.parse(line) as Record<string, unknown>;
      waiting.get(message.id)?.(message);
      index = buffer.indexOf('\n');
    }
  });
  const ask = (message: object): Promise<Record<string, unknown>> =>
    new Promise((resolve) => {
      waiting.set((message as { id: unknown }).id, resolve);
      stdin.write(`${JSON.stringify(message)}\n`);
    });
  return { stdin, stdout, ask };
}

const INITIALIZE = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'stdio-test', version: '1.0.0' } } };

describe('stdio', () => {
  it('AC-G1: attaches to the running backend with the per-install token', async () => {
    const { home } = await mcpBackend();
    const pipes = stdioPipes();
    const session = await runMcpStdio({ home, stdin: pipes.stdin, stdout: pipes.stdout });
    expect(session).toMatchObject({ mode: 'attach', name: 'shop' });
    const init = await pipes.ask(INITIALIZE);
    expect(init.result).toMatchObject({ serverInfo: { name: 'mockyard' } });
    const call = await pipes.ask({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'status', arguments: {} } });
    expect(textOf(call.result).summary).toMatch(/^shop runs at/);
    await session.close();
  });

  it('AC-G1: serves a folder headless when no engine runs it', async () => {
    const home = tempDir();
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(SHOP));
    const pipes = stdioPipes();
    const session = await runMcpStdio({ home, dir, stdin: pipes.stdin, stdout: pipes.stdout });
    expect(session).toMatchObject({ mode: 'headless', name: 'shop' });
    await pipes.ask(INITIALIZE);
    const list = await pipes.ask({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    expect((list.result as { tools: { name: string }[] }).tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(['status', 'list_endpoints', 'get_logs']));
    await session.close();
  });

  it('AC-M19: a revoked agent token is refused when the folder is served headless', async () => {
    const home = tempDir();
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(SHOP));
    const agents = new AgentRegistry(home);
    const made = agents.create('Cursor', 'read-only');
    agents.revoke(made.id);
    const pipes = stdioPipes();
    await expect(runMcpStdio({ home, dir, token: made.token, stdin: pipes.stdin, stdout: pipes.stdout })).rejects.toThrow(/revoked or unknown/);
    await expect(runMcpStdio({ home, dir, token: 'agt_nope', stdin: pipes.stdin, stdout: pipes.stdout })).rejects.toThrow(/revoked or unknown/);
  });

  it('AC-M19: a live agent narrows the headless session to its own profile', async () => {
    const home = tempDir();
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(SHOP));
    const made = new AgentRegistry(home).create('Reader', 'read-only');
    const pipes = stdioPipes();
    const session = await runMcpStdio({ home, dir, token: made.token, profile: 'full', stdin: pipes.stdin, stdout: pipes.stdout });
    await pipes.ask(INITIALIZE);
    const list = await pipes.ask({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    const names = (list.result as { tools: { name: string }[] }).tools.map((tool) => tool.name);
    expect(names).toContain('status');
    expect(names).not.toContain('set_handler');
    await session.close();
  });

  it('AC-M1: a headless folder nobody trusted refuses handler writes', async () => {
    const home = tempDir();
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(SHOP));
    const pipes = stdioPipes();
    const session = await runMcpStdio({ home, dir, profile: 'full', stdin: pipes.stdin, stdout: pipes.stdout });
    await pipes.ask(INITIALIZE);
    const call = await pipes.ask({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'set_handler', arguments: { name: 'x.js', code: 'export default () => ({});' } } });
    expect((call.result as { isError?: boolean }).isError).toBe(true);
    expect(JSON.stringify(call.result)).toContain('trust the folder');
    await session.close();
  });
});
