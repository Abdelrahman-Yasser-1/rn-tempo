import type { CookieOptions, Request, RequestHandler, Response } from 'express';

import { ROLES, type Role } from '../../contract/admin/roles.ts';
import type { SignedInAdmin } from '../../shared/admin-mount.ts';
import { secondsAfter, type Clock } from '../../shared/clock.ts';
import type { Database } from '../../shared/database.ts';
import type { Env } from '../../shared/env.ts';
import { Problem } from '../../shared/problem.ts';
import { deriveKey, keyedHash, passwordMatches, randomToken } from '../../shared/secrets.ts';
import { writeAudit } from '../audit/audit.ts';
import type { SecondFactor } from './second-factor.ts';

const MAX_ATTEMPTS = 5;
const LOCK_SECONDS = 15 * 60;
const SESSION_SECONDS = 8 * 3600;

type Credentials = Readonly<{ email: string; password: string; code: string }>;
type Deps = Readonly<{
  env: Pick<Env, 'APP_ENV'>;
  portal: Portal;
  db: Database;
  clock: Clock;
  factor: SecondFactor;
}>;

export type Portal = Readonly<{ origin: string; secret: string }>;

/** The column is a plain text. A role that this version does not know may do nothing. */
export function toRole(value: string): Role {
  const role = ROLES.find((known) => known === value);
  if (!role) {
    throw new Problem(403, 'Your role does not allow this');
  }
  return role;
}

/**
 * Refuses a change that another site sent with the admin's cookie. Browsers always send `Origin` with
 * these methods and no page can forge it.
 */
export function onlyFromPortal({ origin }: Portal): RequestHandler {
  return (request, _response, next) => {
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    if (!isRead && request.get('Origin') !== origin) {
      throw new Problem(403, 'Only the portal may call this');
    }
    next();
  };
}

export type AdminSessions = ReturnType<typeof createAdminSessions>;

export function createAdminSessions({ env, portal, db, clock, factor }: Deps) {
  const key = deriveKey(portal.secret, 'admin-session');
  // Browsers accept a `__Host-` cookie only over https and never from another subdomain.
  const isSecure = env.APP_ENV !== 'dev';
  const cookieName = isSecure ? '__Host-portal_session' : 'portal_session';
  const cookie: CookieOptions = {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'strict',
    path: '/',
  };

  /**
   * All failures give the same answer: a guesser must not learn that the password was right, or that
   * the account is locked.
   */
  async function signIn({ email, password, code }: Credentials, response: Response) {
    const known = await db.orm.public.Admin.first({ email });
    // Outside the transaction, because it is slow on purpose. It also runs for an unknown address.
    const isRightPassword = await passwordMatches(known?.passwordHash, password);
    const token = randomToken();

    // Never throw in here: that would undo the count of failures.
    const admin = await db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const now = clock();
      // Tries for one account wait here for each other, so that each is counted and no code works twice.
      const row = await tables.Admin.where({ email }).forNoKeyUpdate().first();
      if (!row || row.disabledAt || (row.lockedUntil && row.lockedUntil > now)) {
        return undefined;
      }
      const step =
        isRightPassword && row.passwordHash === known?.passwordHash
          ? factor.check(row.secondFactor, code, row.lastStep, now)
          : undefined;
      const account = tables.Admin.where({ id: row.id });
      if (step === undefined) {
        const failedAttempts = row.failedAttempts + 1;
        const isLocked = failedAttempts >= MAX_ATTEMPTS;
        await account.updateAll({
          failedAttempts: isLocked ? 0 : failedAttempts,
          lockedUntil: isLocked ? secondsAfter(now, LOCK_SECONDS) : null,
        });
        if (isLocked) {
          await writeAudit(tables, now, row, { action: 'admin.lock', target: `admin:${row.id}` });
        }
        return undefined;
      }
      await account.updateAll({ failedAttempts: 0, lockedUntil: null, lastStep: step });
      await tables.AdminSession.where({ adminId: row.id })
        .where((session) => session.expiresAt.lte(now))
        .deleteAll();
      await tables.AdminSession.create({
        adminId: row.id,
        tokenHash: keyedHash(key, token),
        expiresAt: secondsAfter(now, SESSION_SECONDS),
      });
      await writeAudit(tables, now, row, { action: 'admin.sign-in', target: `admin:${row.id}` });
      return row;
    });
    if (!admin) {
      throw new Problem(401, 'The email, password or code is wrong');
    }
    response.cookie(cookieName, token, { ...cookie, maxAge: SESSION_SECONDS * 1000 });
    return admin;
  }

  /** It asks the database each time, so a disabled admin or a new role counts at once. */
  async function authenticate(request: Request): Promise<SignedInAdmin> {
    const token = request.headers.cookie
      ?.split('; ')
      .find((part) => part.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
    const session =
      token === undefined
        ? null
        : await db.orm.public.AdminSession.where({ tokenHash: keyedHash(key, token) })
            .include('admin')
            .first();
    if (!session || session.expiresAt <= clock() || session.admin.disabledAt) {
      throw new Problem(401, 'Sign in first');
    }
    const { id, name, email, role } = session.admin;
    return { id, name, email, role: toRole(role), sessionId: session.id };
  }

  async function signOut({ sessionId }: SignedInAdmin, response: Response): Promise<void> {
    await db.orm.public.AdminSession.where({ id: sessionId }).deleteAll();
    response.clearCookie(cookieName, cookie);
  }

  return { signIn, authenticate, signOut };
}
