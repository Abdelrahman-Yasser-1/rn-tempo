import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { expect, it } from 'vitest';
import { createMcpServer } from '../src/mcp/server.ts';
import { BatchTracker } from '../src/mcp/batch.ts';
import { permissionsFor } from '../src/mcp/permissions.ts';
import { SnapshotShelf } from '../src/snapshots.ts';
import { tempDir } from './helpers.ts';
import { fixture } from './wp1-helpers.ts';

it('AC-M1: full-profile MCP refuses handler writes in an untrusted folder', async () => {
  const backend = fixture({ name: 'trust' }, { requireTrust: true, userDataHome: tempDir() });
  const shelf = new SnapshotShelf(backend.manager);
  const api = async (method: string, path: string, body?: unknown) => {
    if (path === '/snapshots') return { status: 201, body: await shelf.create('Before handler') };
    const reply = await backend.call(path, method, body);
    return { status: reply.status, body: reply.body };
  };
  const server = createMcpServer({ api, batches: new BatchTracker(), permissions: permissionsFor('full'), dir: backend.dir, activity: false });
  const client = new Client({ name: 'test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(a);
    await client.connect(b);
    const result = await client.callTool({ name: 'set_handler', arguments: { name: 'test.js', code: 'export default () => ({ ok: true });' } });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('trust the folder in Mockyard');
    expect(existsSync(join(backend.dir, 'handlers', 'test.js'))).toBe(false);
  } finally { await client.close(); await server.close(); backend.engine.close(); }
});
