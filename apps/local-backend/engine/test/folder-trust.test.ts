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
