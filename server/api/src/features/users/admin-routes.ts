import { or } from '@prisma/orm-family-sql/orm-client';

import type { AppDeps } from '../../app.ts';
import { PAGE_SIZE } from '../../contract/admin/shared.ts';
import { disableUser, getUser, listUsers, revokeUserSessions } from '../../contract/admin/users.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';

type UserRow = Readonly<{
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  emailVerifiedAt: Date | null;
  disabledAt: Date | null;
  createdAt: Date;
}>;

const view = ({ emailVerifiedAt, disabledAt, createdAt, ...user }: UserRow) => ({
  ...user,
  emailVerified: emailVerifiedAt !== null,
  disabled: disabledAt !== null,
  createdAt: createdAt.toISOString(),
});

/** `%`, `_` and `\` have a meaning in LIKE. A search for `a_b` must not find `axb`. */
const contains = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

export function userAdminRoutes(mount: AdminMount, { db, clock }: Pick<AppDeps, 'db' | 'clock'>) {
  async function find(tables: Tables, id: number) {
    const user = await tables.User.where({ id }).first();
    if (!user) {
      throw new Problem(404, 'Not found');
    }
    return user;
  }

  /** Ends every session. Access tokens stop too, because each request looks at the session. */
  async function signOutEverywhere(tables: Tables, userId: number): Promise<number> {
    const ended = await tables.Session.where({ userId })
      .where((row) => row.revokedAt.isNull())
      .updateAll({ revokedAt: clock() });
    return ended.length;
  }

  mount.read(listUsers, async ({ query: { search, page } }) => {
    const pattern = contains(search);
    const found = db.orm.public.User.where((row) =>
      or(
        row.username.ilike(pattern),
        row.email.ilike(pattern),
        row.firstName.ilike(pattern),
        row.lastName.ilike(pattern),
      ),
    );
    const { total } = await found.aggregate((all) => ({ total: all.count() }));
    const rows = await found
      .orderBy((row) => row.id.desc())
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all();
    return { total, pageSize: PAGE_SIZE, items: rows.map(view) };
  });

  mount.read(getUser, async ({ params: { id } }) => {
    const user = await find(db.orm.public, id);
    const { activeSessions } = await db.orm.public.Session.where({ userId: id })
      .where((row) => row.revokedAt.isNull())
      .where((row) => row.refreshTokens.some((token) => token.expiresAt.gt(clock())))
      .aggregate((all) => ({ activeSessions: all.count() }));
    return { ...view(user), activeSessions };
  });

  mount.write(disableUser, async ({ params: { id }, body: { disabled } }, tables) => {
    const user = await find(tables, id);
    const disabledAt = disabled ? (user.disabledAt ?? clock()) : null;
    await tables.User.where({ id }).updateAll({ disabledAt });
    if (disabled) {
      await signOutEverywhere(tables, id);
    }
    const changes = { disabled: { from: user.disabledAt !== null, to: disabled } };
    return {
      reply: view({ ...user, disabledAt }),
      audit: { action: disabled ? 'user.disable' : 'user.enable', target: `user:${id}`, changes },
    };
  });

  mount.write(revokeUserSessions, async ({ params: { id } }, tables) => {
    await find(tables, id);
    const revoked = await signOutEverywhere(tables, id);
    return { reply: { revoked }, audit: { action: 'user.sign-out', target: `user:${id}` } };
  });
}
