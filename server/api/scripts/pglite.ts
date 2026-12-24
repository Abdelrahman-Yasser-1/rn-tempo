import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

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
  const server = new PGLiteSocketServer({
    db: pglite,
    host: '127.0.0.1',
    port: options.port ?? 0,
    maxConnections: 20,
  });
  await server.start();
  const address = server.getServerConn();
  return {
    url: `postgres://postgres:postgres@${address}/postgres?sslmode=disable`,
    /** The whole database as a file, to start another one from. */
    snapshot: () => pglite.dumpDataDir('none'),
    async stop() {
      await server.stop();
      await pglite.close();
    },
  };
}
