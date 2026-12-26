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
import type { Mail } from '../src/shared/mailer.ts';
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
  const mails: Mail[] = [];
  let now = Date.now();
  const settings = loadEnv({ DATABASE_URL: database.url, AUTH_SECRET: 's'.repeat(32), ...env });
  const mailer = {
    send(mail: Mail) {
      mails.push(mail);
      return Promise.resolve();
    },
  };
  const pictures = new Map<string, Uint8Array>();
  const media = {
    put(name: string, bytes: Uint8Array) {
      pictures.set(name, bytes);
      return Promise.resolve();
    },
    get: (name: string) => Promise.resolve(pictures.get(name)),
    remove(name: string) {
      pictures.delete(name);
      return Promise.resolve();
    },
  };
  const app = createApp({
    env: settings,
    db,
    clock: () => new Date(now),
    mailer,
    media,
    logger: createLogger(settings, { write: (line) => void log.push(line) }),
  });
  return {
    app,
    db,
    log,
    mails,
    mailer,
    media,
    /** The files of the store, by name. */
    pictures,
    now: () => new Date(now),
    /** Moves the API's clock forward. */
    wait(seconds: number) {
      now += seconds * 1000;
    },
    request: supertest(app),
    stopDatabase: database.stop,
    async stop() {
      await db.close();
      await database.stop();
    },
  };
}

export type TestApi = Awaited<ReturnType<typeof startApi>>;

let count = 0;

/** A new account with its own name, created through the API. */
export async function register(api: TestApi, change: Readonly<Record<string, string>> = {}) {
  count += 1;
  const account = {
    firstName: 'Nour',
    lastName: 'Adel',
    username: `nour${count}`,
    email: `nour${count}@example.com`,
    password: 'correct-horse-1',
    ...change,
  };
  const reply = await api.request.post('/api/v1/users/add').send(account);
  if (reply.status !== 201) {
    throw new Error(`register answered ${reply.status}`);
  }
  return { ...account, id: (reply.body as { id: number }).id };
}

/** The code in the last mail to an address. */
export function lastCode(api: TestApi, email: string): string {
  const mail = api.mails.findLast(({ to }) => to === email);
  return /\d{6}/.exec(mail?.text ?? '')?.[0] ?? 'no code';
}

/** Registers and signs in. */
export async function signIn(api: TestApi) {
  const account = await register(api);
  const reply = await api.request.post('/api/v1/auth/login').send(account);
  const { accessToken, refreshToken } = reply.body as Record<
    'accessToken' | 'refreshToken',
    string
  >;
  return { ...account, accessToken, refreshToken };
}
