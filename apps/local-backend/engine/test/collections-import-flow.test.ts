import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { formatImport, importFromCli } from '../src/import/cli-import.ts';

import { json, serve, stopAll, tempDir } from './helpers.ts';
import { fixture } from './import-helpers.ts';

afterEach(stopAll);

async function setup() {
  const { backend, url, dir } = await serve({ name: 'shop' });
  const admin = `http://127.0.0.1:${String(backend.admin.port)}/__admin`;
  const send = (path: string, body: unknown): Promise<Response> =>
    fetch(`${admin}${path}`, { method: 'POST', headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { url, dir, send };
}

describe('T17.H5 importing collections through the admin API and the CLI', () => {
  it('previews and applies a Mockoon environment, then serves its routes under its prefix with every response as a scenario', async () => {
    const { url, dir, send } = await setup();
    const text = fixture('collections/shop.mockoon.json');
    const preview = await json(await send('/import/preview', { text, name: 'shop.json' }));
    expect(preview).toMatchObject({ format: 'mockoon', title: 'Shop mock', total: 3, firstImport: true });
    const applied = await send('/import/apply', { text, name: 'shop.json', expectHash: preview.hash });
    expect(applied.status).toBe(200);
    const user = await fetch(`${url}/api/users/1`);
    expect(user.status).toBe(200);
    expect(user.headers.get('x-request-id')).toBe('abc-123');
    expect(await user.json()).toEqual({ id: 1, name: 'Ada' });
    const missing = await fetch(`${url}/api/users/0`, { headers: { 'x-tempo-scenario': '404 missingUser' } });
    expect(missing.status).toBe(404);
    const definition = JSON.parse(readFileSync(join(dir, 'backend.json'), 'utf8')) as { basePath?: string; imports: { format: string; source: string }[] };
    expect(definition.basePath).toBe('/api');
    expect(definition.imports.at(-1)).toMatchObject({ format: 'mockoon', source: 'shop.json' });
  });

  it('imports a Postman collection again without changes as all unchanged', async () => {
    const { send } = await setup();
    const text = fixture('collections/shop.postman_collection.json');
    expect((await send('/import/apply', { text, name: 'shop.postman_collection.json' })).status).toBe(200);
    const again = await json(await send('/import/preview', { text, name: 'shop.postman_collection.json' }));
    const diff = again.diff as { added: unknown[]; changed: unknown[]; unchanged: unknown[] };
    expect(diff.added).toHaveLength(0);
    expect(diff.changed).toHaveLength(0);
    expect(diff.unchanged).toHaveLength(4);
  });

  it('answers 400 with the supported kinds for a file it cannot read', async () => {
    const { send } = await setup();
    const answer = await send('/import/preview', { text: '{"nothing":"here"}', name: 'x.json' });
    expect(answer.status).toBe(400);
    expect(JSON.stringify(await answer.json())).toContain('HAR file');
  });

  it('creates a backend from a HAR file with `import --from` and reports the format by name', async () => {
    const dir = join(tempDir(), 'recorded');
    const source = join(dir, '..', 'traffic.har');
    writeFileSync(source, fixture('collections/traffic.har'));
    const result = await importFromCli(dir, source, { now: () => new Date('2026-12-12T00:00:00Z') });
    expect(result.created).toBe(true);
    expect(result.applied?.added).toHaveLength(5);
    expect(formatImport(result, false)).toContain('Imported 5 endpoint(s) from a HAR file.');
  });
});
