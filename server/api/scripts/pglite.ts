import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { PGlite } from '@electric-sql/pglite';

import { servePglite } from './pglite-server.ts';

const run = promisify(execFile);
const API_DIR = new URL('..', import.meta.url).pathname;

/** Applies `prisma/migrations` the way a deployment does. */
export async function migrate(url: string): Promise<void> {
  await run('yarn', ['prisma', 'db', 'migrate', '--db', url], {
    cwd: API_DIR,
    env: { ...process.env, CI: '1', DO_NOT_TRACK: '1', CHECKPOINT_DISABLE: '1' },
  });
}

/** PostgreSQL inside this process: no Docker, nothing to install. It accepts several connections. */
export async function startPglite(
  options: Readonly<{ dataDir?: string; snapshot?: Blob; port?: number }> = {},
) {
  const pglite = await PGlite.create({
    dataDir: options.dataDir,
    loadDataDir: options.snapshot,
  });
  const server = await servePglite(pglite, options.port ?? 0);
  return {
    url: `postgres://postgres:postgres@127.0.0.1:${server.port}/postgres?sslmode=disable`,
    /** The whole database as a file, to start another one from. */
    snapshot: () => pglite.dumpDataDir('none'),
    async stop() {
      await server.stop();
      await pglite.close();
    },
  };
}
