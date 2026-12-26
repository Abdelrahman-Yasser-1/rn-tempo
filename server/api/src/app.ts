import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { serve, setup } from 'swagger-ui-express';

import { portalRouter } from './features/admins/portal.ts';
import { appConfigRoutes } from './features/app-config/routes.ts';
import { createCodes } from './features/auth/codes.ts';
import { createPasswords } from './features/auth/passwords.ts';
import { authRoutes } from './features/auth/routes.ts';
import { createSessions } from './features/auth/sessions.ts';
import { contentRoutes } from './features/content/routes.ts';
import { databaseSource } from './features/content/source.ts';
import { createStrapiClient } from './features/content/strapi/client.ts';
import { strapiMediaRoutes } from './features/content/strapi/media.ts';
import { strapiSource } from './features/content/strapi/source.ts';
import { healthRoutes } from './features/health/routes.ts';
import { mediaRoutes } from './features/media/routes.ts';
import type { MediaStore } from './features/media/store.ts';
import { createNotifications } from './features/notifications/notifications.ts';
import { notificationRoutes } from './features/notifications/routes.ts';
import { productRoutes } from './features/products/routes.ts';
import { supportRoutes } from './features/support/routes.ts';
import { userRoutes } from './features/users/routes.ts';
import { createPhotos, photoRoutes } from './features/users/photos.ts';
import { createUsers } from './features/users/users.ts';
import type { Clock } from './shared/clock.ts';
import type { Database } from './shared/database.ts';
import { createMount } from './shared/mount.ts';
import type { Env } from './shared/env.ts';
import { requestLog } from './shared/logger.ts';
import type { Mailer } from './shared/mailer.ts';
import { notFound, problemHandler } from './shared/problem.ts';
import { createOpenApi } from './openapi.ts';
import { versionedRouter } from './versions.ts';

export type AppDeps = Readonly<{
  env: Env;
  logger: Logger;
  db: Database;
  mailer: Mailer;
  media: MediaStore;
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
  // No CORS: no other site may call the API. The portal calls it on its own address, through a proxy.

  const sessions = createSessions(deps);
  const photos = createPhotos(deps);
  const users = createUsers({ ...deps, photos });
  const codes = createCodes(deps);
  const passwords = createPasswords({ ...deps, codes, sessions });

  const v1 = Router();
  const mount = createMount(v1, sessions.authenticate);
  healthRoutes(mount, deps);
  authRoutes(mount, { users, codes, sessions, passwords, photos });
  userRoutes(mount, { users, codes });
  photoRoutes(v1, deps);
  notificationRoutes(mount, { notifications: createNotifications({ ...deps, users }) });
  supportRoutes(mount, { ...deps, authenticate: sessions.authenticate });
  productRoutes(mount, deps);
  appConfigRoutes(mount, deps);
  const { STRAPI_URL: url, STRAPI_TOKEN: token } = env;
  if (env.CMS_SOURCE === 'strapi' && url !== undefined && token !== undefined) {
    const strapi = createStrapiClient({ url, token }, deps);
    contentRoutes(mount, strapiSource(strapi));
    strapiMediaRoutes(v1, strapi);
  } else {
    contentRoutes(mount, databaseSource(deps));
    mediaRoutes(v1, deps);
  }
  if (env.PORTAL_ORIGIN !== undefined && env.PORTAL_SECRET !== undefined) {
    v1.use(portalRouter(deps, { origin: env.PORTAL_ORIGIN, secret: env.PORTAL_SECRET }));
  }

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
