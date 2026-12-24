import {
  acceptInvite,
  inviteAdmin,
  listAdmins,
  openInvite,
  removeInvite,
  updateAdmin,
} from '../../contract/admin/admins.ts';
import { ROLE_PERMISSIONS } from '../../contract/admin/roles.ts';
import { getPortalSession, signInToPortal, signOutOfPortal } from '../../contract/admin/session.ts';
import type { AppDeps } from '../../app.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import type { Env } from '../../shared/env.ts';
import { Problem } from '../../shared/problem.ts';
import { limitRequests } from '../../shared/rate-limit.ts';
import { changesOf } from '../audit/audit.ts';
import { toRole, type AdminSessions } from './admin-sessions.ts';
import type { Invites } from './invites.ts';

type AdminRow = Readonly<{
  id: number;
  name: string;
  email: string;
  role: string;
  disabledAt: Date | null;
  createdAt: Date;
}>;

type Person = Pick<AdminRow, 'id' | 'name' | 'email' | 'role'>;

const sessionOf = ({ id, name, email, role }: Person, { CMS_SOURCE, STRAPI_ADMIN_URL }: Env) => {
  const known = toRole(role);
  return {
    id,
    name,
    email,
    role: known,
    permissions: [...ROLE_PERMISSIONS[known]],
    ...(CMS_SOURCE === 'strapi' ? { strapiUrl: STRAPI_ADMIN_URL } : {}),
  };
};

const account = ({ id, name, email, role, disabledAt, createdAt }: AdminRow) => ({
  id,
  name,
  email,
  role: toRole(role),
  disabled: disabledAt !== null,
  createdAt: createdAt.toISOString(),
});

type Deps = Pick<AppDeps, 'env' | 'db' | 'clock'> &
  Readonly<{ sessions: AdminSessions; invites: Invites }>;

export function adminRoutes(mount: AdminMount, { env, db, clock, sessions, invites }: Deps): void {
  // On top of the lock per account: one address may not try many accounts.
  const signInLimit = limitRequests(30, { failuresOnly: true });
  const inviteLimit = limitRequests(30, { failuresOnly: true });

  mount.open(
    signInToPortal,
    async ({ body }, response) => sessionOf(await sessions.signIn(body, response), env),
    signInLimit,
  );
  mount.own(getPortalSession, (admin) => Promise.resolve(sessionOf(admin, env)));
  mount.own(signOutOfPortal, async (admin, response) => {
    await sessions.signOut(admin, response);
    return {};
  });

  mount.open(openInvite, ({ body }) => invites.open(body.token), inviteLimit);
  mount.open(acceptInvite, ({ body }) => invites.accept(body), inviteLimit);

  mount.read(listAdmins, async () => {
    const tables = db.orm.public;
    const admins = await tables.Admin.orderBy((row) => row.id.asc()).all();
    const open = await tables.AdminInvite.where((row) => row.expiresAt.gt(clock()))
      .orderBy((row) => row.id.asc())
      .all();
    return {
      admins: admins.map(account),
      invites: open.map(({ id, email, role, expiresAt }) => ({
        id,
        email,
        role: toRole(role),
        expiresAt: expiresAt.toISOString(),
      })),
    };
  });

  mount.write(updateAdmin, async ({ params: { id }, body }, tables) => {
    const found = await tables.Admin.where({ id }).forNoKeyUpdate().first();
    if (!found) {
      throw new Problem(404, 'Not found');
    }
    if (found.role === 'owner') {
      throw new Problem(409, 'It is an owner. Only the command line changes those');
    }
    const before = account(found);
    const role = body.role ?? before.role;
    const disabled = body.disabled ?? before.disabled;
    const disabledAt = disabled ? (found.disabledAt ?? clock()) : null;
    await tables.Admin.where({ id }).updateAll({ role, disabledAt });
    if (disabled) {
      await tables.AdminSession.where({ adminId: id }).deleteAll();
    }
    if (disabled || role !== before.role) {
      // An open invite would let the person back in, or give the old role back.
      await tables.AdminInvite.where({ email: found.email }).deleteAll();
    }
    const after = { ...before, role, disabled };
    const changes = changesOf(before, after, ['role', 'disabled']);
    return { reply: after, audit: { action: 'admin.update', target: `admin:${id}`, changes } };
  });

  mount.write(inviteAdmin, async ({ body, admin }, tables) => {
    const { invite, send } = await invites.add(tables, body, admin);
    const { id, email } = invite;
    return {
      reply: { id, email, role: body.role, expiresAt: invite.expiresAt.toISOString() },
      audit: {
        action: 'invite.add',
        target: `invite:${id}`,
        changes: { email: { from: null, to: email }, role: { from: null, to: body.role } },
      },
      afterwards: send,
    };
  });

  mount.write(removeInvite, async ({ params: { id } }, tables) => {
    const [invite] = await tables.AdminInvite.where({ id }).deleteAll();
    if (!invite) {
      throw new Problem(404, 'Not found');
    }
    const changes = { email: { from: invite.email, to: null } };
    return { reply: {}, audit: { action: 'invite.remove', target: `invite:${id}`, changes } };
  });
}
