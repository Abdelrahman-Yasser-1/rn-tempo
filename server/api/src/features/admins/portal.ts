import { Router } from 'express';

import type { AppDeps } from '../../app.ts';
import { createAdminMount } from '../../shared/admin-mount.ts';
import { appConfigAdminRoutes } from '../app-config/admin-routes.ts';
import { reportRoutes } from '../audit/routes.ts';
import { contentAdminRoutes } from '../content/admin-routes.ts';
import { contentTypeRoutes } from '../content/type-routes.ts';
import { mediaAdminRoutes } from '../media/routes.ts';
import { notificationAdminRoutes } from '../notifications/admin-routes.ts';
import { supportAdminRoutes } from '../support/admin-routes.ts';
import { userAdminRoutes } from '../users/admin-routes.ts';
import { createAdminSessions, onlyFromPortal, type Portal } from './admin-sessions.ts';
import { createInvites } from './invites.ts';
import { adminRoutes } from './routes.ts';
import { createSecondFactor } from './second-factor.ts';

/** Everything below `/admin`. */
export function portalRouter(deps: AppDeps, portal: Portal): Router {
  const router = Router();
  router.use('/admin', onlyFromPortal(portal));

  const factor = createSecondFactor(portal.secret, new URL(portal.origin).host);
  const sessions = createAdminSessions({ ...deps, portal, factor });
  const invites = createInvites({ ...deps, portal, factor });
  const mount = createAdminMount(router, { ...deps, authenticate: sessions.authenticate });

  adminRoutes(mount, { ...deps, sessions, invites });
  userAdminRoutes(mount, deps);
  notificationAdminRoutes(mount, deps);
  supportAdminRoutes(mount, deps);
  appConfigAdminRoutes(mount, deps);
  if (deps.env.CMS_SOURCE === 'builtin') {
    contentAdminRoutes(mount, deps);
    contentTypeRoutes(mount, deps);
    mediaAdminRoutes(mount, deps);
  }
  reportRoutes(mount, deps);
  return router;
}
