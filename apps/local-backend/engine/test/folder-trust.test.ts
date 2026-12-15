import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { tempDir } from './helpers.ts';
import { context, fixture } from './wp1-helpers.ts';

it('AC-M1: refuses handlers until trusted and remembers trust across instances', async () => {
  const home = tempDir();
  const definition = { name: 'trust', endpoints: [{ id: 'code', type: 'handler' as const, method: 'GET' as const, path: '/code', file: 'handlers/code.js' }, { id: 'plain', type: 'static' as const, method: 'GET' as const, path: '/plain', body: 'ok' }] };
  const first = fixture(definition, { requireTrust: true, userDataHome: home });
  mkdirSync(join(first.dir, 'handlers'));
  writeFileSync(join(first.dir, 'handlers/code.js'), 'export default () => ({ status: 200, body: "code" });');
  try {
    const blocked = await first.engine.handle(context('/code'));
    expect(blocked.status).toBe(503);
    expect(blocked.body).toMatchObject({ title: 'Folder not trusted', type: expect.stringMatching(/\/untrusted-folder$/), detail: expect.stringContaining('trust the folder in Mockyard') });
    expect((await first.engine.handle(context('/plain'))).status).toBe(200);
    expect((await first.call('/trust')).body).toEqual({ path: realpathSync(first.dir), trusted: false, required: true, handlers: 1 });
    expect((await first.call('/trust', 'PUT', { trusted: 'yes' })).status).toBe(400);
    expect((await first.call('/trust', 'PUT', { trusted: true })).body).toMatchObject({ trusted: true });
    expect((await first.engine.handle(context('/code'))).status).toBe(200);
    expect(JSON.parse(readFileSync(join(home, 'trusted-folders.json'), 'utf8'))).toEqual({ folders: [realpathSync(first.dir)] });
  } finally { first.engine.close(); }
  const next = fixture(definition, { requireTrust: true, userDataHome: home }, first.dir);
  try {
    expect((await next.engine.handle(context('/code'))).status).toBe(200);
    await next.call('/trust', 'PUT', { trusted: false });
    expect((await next.engine.handle(context('/code'))).status).toBe(503);
  } finally { next.engine.close(); }
  const plain = fixture(definition, { userDataHome: home }, first.dir);
  try { expect((await plain.engine.handle(context('/code'))).status).toBe(200); }
  finally { plain.engine.close(); }
});

it('AC-M1: CLI create records the new folder in the machine trust store', () => {
  const home = tempDir();
  const dir = join(tempDir(), 'created');
  const result = spawnSync(process.execPath, [join(import.meta.dirname, '../src/cli.ts'), 'create', dir, '--preset', 'empty'], { encoding: 'utf8', env: { ...process.env, HOME: home } });
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(readFileSync(join(home, '.tempo-local-backend/trusted-folders.json'), 'utf8'))).toEqual({ folders: [realpathSync(dir)] });
});

it('AC-M1: an untrusted folder cannot run handler code through a GraphQL resolver either', async () => {
  const home = tempDir();
  const definition = { name: 'trust-gql', endpoints: [{ id: 'post.graphql', type: 'graphql' as const, method: 'POST' as const, path: '/graphql', schema: { source: 'sdl' as const, sdl: 'type Query { shout: String }' }, resolvers: { 'Query.shout': { handler: 'handlers/shout.js' } } }] };
  const site = fixture(definition as never, { requireTrust: true, userDataHome: home });
  mkdirSync(join(site.dir, 'handlers'));
  writeFileSync(join(site.dir, 'handlers/shout.js'), 'export default () => "ran";');
  try {
    const ask = async () => site.engine.handle({ ...context('/graphql', 'POST', { query: '{ shout }' }), headers: { 'content-type': 'application/json' } });
    const blocked = (await ask()).body as { data?: { shout: string | null }; errors?: { message: string }[] };
    expect(blocked.data?.shout ?? null).toBeNull();
    expect(JSON.stringify(blocked)).toContain('trust the folder');
    await site.call('/trust', 'PUT', { trusted: true });
    expect(((await ask()).body as { data: { shout: string } }).data.shout).toBe('ran');
  } finally { site.engine.close(); }
});

it('AC-M1: the handler pool itself refuses to run while the folder is not allowed', async () => {
  const { HandlerPool } = await import('../src/handlers.ts');
  const pool = new HandlerPool(undefined, () => false);
  const result = await pool.run({ file: '/nonexistent.js' } as never);
  expect(result).toMatchObject({ kind: 'error', message: expect.stringContaining('trust the folder') });
  await pool.close();
});
