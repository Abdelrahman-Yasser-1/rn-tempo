import cors from 'cors';
import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';

import { healthRoutes } from './features/health/routes.ts';
import type { Database } from './shared/database.ts';
import type { Authenticate } from './shared/endpoint.ts';
import { createMount } from './shared/endpoint.ts';
import type { Env } from './shared/env.ts';
import { requestLog } from './shared/logger.ts';
import { notFound, Problem, problemHandler } from './shared/problem.ts';
import { versionedRouter } from './versions.ts';

const BODY_LIMIT = '100kb';

export type AppDeps = Readonly<{
  env: Env;
  logger: Logger;
  db: Database;
}>;

/** Builds the whole API. Nothing here reads the environment or opens a port, so tests can call it. */
export function createApp(deps: AppDeps): Express {
  const { env, logger } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(requestLog(logger));
  app.use(helmet());
  // Without a portal no browser may call the API. The mobile app is not a browser and needs no CORS.
  app.use(cors({ origin: env.PORTAL_ORIGIN ?? false, credentials: true }));
  app.use(express.json({ limit: BODY_LIMIT }));

  const authenticate: Authenticate = () => Promise.reject(new Problem(401, 'Sign in first'));
  const v1 = Router();
  const mount = createMount(v1, authenticate);
  healthRoutes(mount, deps);

  app.use('/api', versionedRouter({ v1: { router: v1 } }));
  app.use(notFound);
  app.use(problemHandler(logger));
  return app;
}
