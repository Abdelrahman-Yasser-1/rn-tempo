import { createApp } from './app.ts';
import { createMediaStore } from './features/media/store.ts';
import { createDatabase } from './shared/database.ts';
import { loadEnv } from './shared/env.ts';
import { createLogger } from './shared/logger.ts';
import { createMailer } from './shared/mailer.ts';

/** Longer than any request should take, shorter than the 10 s that Docker waits before it kills. */
const SHUTDOWN_MS = 8000;

const env = loadEnv(process.env);
const logger = createLogger(env);
const db = createDatabase(env.DATABASE_URL);

const deps = {
  env,
  logger,
  db,
  mailer: createMailer(env),
  media: createMediaStore(env),
  clock: () => new Date(),
};
const server = createApp(deps).listen(env.PORT, (error) => {
  if (error) {
    logger.error({ err: error }, 'cannot start');
    process.exit(1);
  }
  logger.info({ port: env.PORT, env: env.APP_ENV }, 'listening');
});

/** Lets running requests finish, then closes the database. */
function stop(signal: string): void {
  logger.info({ signal }, 'stopping');
  setTimeout(() => process.exit(1), SHUTDOWN_MS).unref();
  server.close(() => {
    void db.close().finally(() => process.exit(0));
  });
  server.closeIdleConnections();
}

process.once('SIGTERM', stop);
process.once('SIGINT', stop);
