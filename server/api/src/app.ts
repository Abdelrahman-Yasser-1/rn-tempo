import cors from 'cors';
import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { serve, setup } from 'swagger-ui-express';

import { appConfigRoutes } from './features/app-config/routes.ts';
import { createCodes } from './features/auth/codes.ts';
import { authRoutes } from './features/auth/routes.ts';
import { createSessions } from './features/auth/sessions.ts';
import { contentRoutes } from './features/content/routes.ts';
import { healthRoutes } from './features/health/routes.ts';
import { productRoutes } from './features/products/routes.ts';
import { userRoutes } from './features/users/routes.ts';
import { createUsers } from './features/users/users.ts';
import type { Clock } from './shared/clock.ts';
import type { Database } from './shared/database.ts';
import { createMount } from './shared/endpoint.ts';
import type { Env } from './shared/env.ts';
import { requestLog } from './shared/logger.ts';
import type { Mailer } from './shared/mailer.ts';
import { notFound, problemHandler } from './shared/problem.ts';
import { createOpenApi } from './openapi.ts';
import { versionedRouter } from './versions.ts';

const BODY_LIMIT = '100kb';

export type AppDeps = Readonly<{
  env: Env;
  logger: Logger;
  db: Database;
  mailer: Mailer;
  clock: Clock;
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

  const sessions = createSessions(deps);
  const users = createUsers(deps);
  const codes = createCodes(deps);

  const v1 = Router();
  const mount = createMount(v1, sessions.authenticate);
  healthRoutes(mount, deps);
  authRoutes(mount, { users, codes, sessions });
  userRoutes(mount, { users, codes });
  productRoutes(mount, deps);
  appConfigRoutes(mount, deps);
  contentRoutes(mount, deps);

  if (env.APP_ENV !== 'prod') {
    const document = createOpenApi();
    app.get('/openapi.json', (_request, response) => {
      response.json(document);
    });
    app.use('/docs', serve, setup(document));
  }
  app.use('/api', versionedRouter({ v1: { router: v1 } }));
  app.use(notFound);
  app.use(problemHandler(logger));
  return app;
}
