import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import pg from 'pg';
import supertest from 'supertest';
import { inject } from 'vitest';

import { startPglite } from '../scripts/pglite.ts';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/shared/database.ts';
import { loadEnv } from '../src/shared/env.ts';
import { createLogger } from '../src/shared/logger.ts';
import { TEMPLATE_DATABASE } from './global-setup.ts';

/** An empty, migrated database of its own: PGlite, or a database on `TEST_DATABASE_URL`. */
export async function startDatabase(): Promise<{ url: string; stop: () => Promise<void> }> {
  const snapshotFile = inject('snapshotFile');
  if (snapshotFile !== null) {
    return startPglite({ snapshot: new Blob([await readFile(snapshotFile)]) });
  }
  const url = new URL(process.env['TEST_DATABASE_URL'] ?? '');
  const admin = url.href;
  const name = `tempo_test_${randomUUID().replaceAll('-', '')}`;
  const query = async (sql: string) => {
    const client = new pg.Client({ connectionString: admin });
    await client.connect();
    await client.query(sql).finally(() => client.end());
  };
  await query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DATABASE}`);
  url.pathname = name;
  return { url: url.href, stop: () => query(`DROP DATABASE ${name} WITH (FORCE)`) };
}

/** The API on its own database, with its log and its clock in the hands of the test. */
export async function startApi(env: Readonly<Record<string, string>> = {}) {
  const database = await startDatabase();
  const db = createDatabase(database.url);
  const log: string[] = [];
  const settings = loadEnv({ DATABASE_URL: database.url, AUTH_SECRET: 's'.repeat(32), ...env });
  const app = createApp({
    env: settings,
    db,
    logger: createLogger(settings, { write: (line) => void log.push(line) }),
  });
  return {
    app,
    db,
    log,
    request: supertest(app),
    stopDatabase: database.stop,
    async stop() {
      await db.close();
      await database.stop();
    },
  };
}

export type TestApi = Awaited<ReturnType<typeof startApi>>;
