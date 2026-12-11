import { existsSync, realpathSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { Engine } from '../src/engine.ts';
import { openBackend } from '../src/folder.ts';
import { ADMIN_ROLE_TABLE, decide } from '../src/roles.ts';
import type { ProjectLocation } from '../src/shared/admin-api.ts';

import { json, serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

const definition = { name: 'where', endpoints: [{ id: 'ping', type: 'static' as const, method: 'GET' as const, path: '/ping', body: { pong: true } }] };

describe('T17.D0b project file and data location', () => {
  it('AC-1: the admin API gives the project folder, the project file, the data folder and the database', async () => {
    const { backend, dir } = await serve(definition);
    const response = await fetch(`http://127.0.0.1:${backend.admin.port}/__admin/project`, { headers: { authorization: `Bearer ${backend.admin.token}` } });
    expect(response.status).toBe(200);
    const location = (await json(response)) as unknown as ProjectLocation;
    const folder = realpathSync(dir);
    expect(realpathSync(location.folder)).toBe(folder);
    expect(location.definitionFile).toBe(join(location.folder, 'backend.json'));
    expect(location.dataFolder).toBe(join(location.folder, '.data'));
    expect(location.database).toBe(join(location.dataFolder, 'db.sqlite'));
    for (const path of [location.folder, location.definitionFile, location.dataFolder, location.database ?? '']) {
      expect(isAbsolute(path)).toBe(true);
      expect(existsSync(path)).toBe(true);
    }
  });

  it('AC-2: the paths need the admin token', async () => {
    const { backend } = await serve(definition);
    expect((await fetch(`http://127.0.0.1:${backend.admin.port}/__admin/project`)).status).toBe(401);
  });

  it('AC-3: the public port never serves them', async () => {
    const { url } = await serve(definition);
    expect((await fetch(`${url}/__admin/project`)).status).toBe(404);
  });

  it('AC-4: with the database in memory, the database is null', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(definition));
    const engine = Engine.start(openBackend(dir), { memory: true });
    try {
      expect(engine.databasePath).toBeNull();
    } finally {
      engine.close();
    }
  });

  it('AC-5: on a shared server only the owner may read them, because they name folders on that machine', () => {
    expect(ADMIN_ROLE_TABLE['GET /project']).toBe('owner');
    const actor = { kind: 'account' as const, id: '1', label: 'member' };
    for (const role of ['viewer', 'editor', 'admin'] as const) expect(decide({ actor, role }, 'GET /project').ok).toBe(false);
    expect(decide({ actor, role: 'owner' }, 'GET /project').ok).toBe(true);
    expect(decide({ actor, role: 'admin', keyScope: 'admin' }, 'GET /project').ok).toBe(false);
    expect(decide({ actor, role: 'viewer' }, 'GET /info').ok).toBe(true);
  });
});
