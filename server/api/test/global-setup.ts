import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import pg from 'pg';
import type { TestProject } from 'vitest/node';

import { migrate, startPglite } from '../scripts/pglite.ts';

export const TEMPLATE_DATABASE = 'tempo_test_template';

declare module 'vitest' {
  // Vitest reads the types of `provide` and `inject` from this interface.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- merging needs an interface
  export interface ProvidedContext {
    /** A migrated PGlite database to copy, or `null` when a real server is used. */
    snapshotFile: string | null;
    /** The `src` folder of the app. Set in `vitest.config.ts`. */
    appSource: string;
  }
}

/** Migrates one empty database. Each test file then starts from a copy, which takes milliseconds. */
export default async function setup(project: TestProject) {
  const server = process.env['TEST_DATABASE_URL'];
  if (server) {
    const client = new pg.Client({ connectionString: server });
    await client.connect();
    await client.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DATABASE} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${TEMPLATE_DATABASE}`);
    await client.end();
    const url = new URL(server);
    url.pathname = TEMPLATE_DATABASE;
    await migrate(url.href);
    project.provide('snapshotFile', null);
    return undefined;
  }
  const folder = await mkdtemp(path.join(tmpdir(), 'tempo-api-'));
  const database = await startPglite();
  await migrate(database.url);
  const file = path.join(folder, 'migrated.tar');
  await writeFile(file, Buffer.from(await (await database.snapshot()).arrayBuffer()));
  await database.stop();
  project.provide('snapshotFile', file);
  return () => rm(folder, { recursive: true, force: true });
}
