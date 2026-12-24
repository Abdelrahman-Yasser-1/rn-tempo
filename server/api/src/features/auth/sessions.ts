import type { Request } from 'express';
import { errors, jwtVerify, SignJWT } from 'jose';

import type { Clock } from '../../shared/clock.ts';
import { secondsAfter } from '../../shared/clock.ts';
import type { Database, Tables } from '../../shared/database.ts';
import type { SessionUser } from '../../shared/mount.ts';
import type { Env } from '../../shared/env.ts';
import { Problem } from '../../shared/problem.ts';
import { deriveKey, keyedHash, randomToken } from '../../shared/secrets.ts';

/** How long a used refresh token still works. A phone that lost the reply sends it again. */
const REUSE_GRACE_SECONDS = 30;
const DAY_SECONDS = 24 * 3600;
const BEARER = /^Bearer (\S+)$/i;

type Rotation = SessionUser & { refreshToken: string };

export type Sessions = ReturnType<typeof createSessions>;

/** Ends every session of a person. Access tokens stop too, because each request looks at the session. */
export async function endSessions(tables: Tables, userId: number, now: Date): Promise<number> {
  const ended = await tables.Session.where({ userId })
    .where((row) => row.revokedAt.isNull())
    .updateAll({ revokedAt: now });
  return ended.length;
}

export function createSessions(deps: Readonly<{ env: Env; db: Database; clock: Clock }>) {
  const { env, db, clock } = deps;
  const accessKey = deriveKey(env.AUTH_SECRET, 'access-token');
  const refreshKey = deriveKey(env.AUTH_SECRET, 'refresh-token');

  async function addRefreshToken(tables: Tables, sessionId: string): Promise<string> {
    const token = randomToken();
    await tables.RefreshToken.create({
      sessionId,
      tokenHash: keyedHash(refreshKey, token),
      expiresAt: secondsAfter(clock(), env.REFRESH_TOKEN_DAYS * DAY_SECONDS),
    });
    return token;
  }

  /** `minutes` can only shorten the lifetime from the environment. */
  function signAccessToken({ id, sessionId }: SessionUser, minutes = Infinity): Promise<string> {
    const lifetime = Math.min(minutes, env.ACCESS_TOKEN_MINUTES) * 60;
    return new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(id))
      .setExpirationTime(secondsAfter(clock(), lifetime))
      .sign(accessKey);
  }

  async function open(tables: Tables, userId: number): Promise<Rotation> {
    const { id: sessionId } = await tables.Session.create({ userId });
    return { id: userId, sessionId, refreshToken: await addRefreshToken(tables, sessionId) };
  }

  /** Ends the session of a refresh token, also when the token was used or is too old. */
  async function end(token: string): Promise<void> {
    const tables = db.orm.public;
    const found = await tables.RefreshToken.first({ tokenHash: keyedHash(refreshKey, token) });
    if (found) {
      await tables.Session.where({ id: found.sessionId })
        .where((row) => row.revokedAt.isNull())
        .updateAll({ revokedAt: clock() });
    }
  }

  /**
   * Replaces a refresh token. A token that comes back after the grace time was copied by somebody,
   * so the whole session ends. Returns `undefined` when the caller must sign in again.
   */
  async function rotate(token: string): Promise<Rotation | undefined> {
    // Never throw in here: that would undo the revocation.
    return db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const now = clock();
      const found = await tables.RefreshToken.first({ tokenHash: keyedHash(refreshKey, token) });
      if (!found || found.expiresAt <= now) {
        return undefined;
      }
      const { sessionId } = found;
      // Requests of one session wait here for each other. Without the lock, two that arrive together
      // do not see the token that the other one adds, and both tokens stay alive.
      const session = await tables.Session.where({ id: sessionId }).forNoKeyUpdate().first();
      const user = session && (await tables.User.first({ id: session.userId }));
      if (!session || session.revokedAt || !user || user.disabledAt) {
        return undefined;
      }
      const usedAt = (await tables.RefreshToken.first({ id: found.id }))?.usedAt;
      if (usedAt && now > secondsAfter(usedAt, REUSE_GRACE_SECONDS)) {
        await tables.Session.where({ id: sessionId }).updateAll({ revokedAt: now });
        return undefined;
      }
      // Retires this token, or the one that its first use returned. Only one line of tokens stays
      // alive, so two holders of a session cannot both keep going.
      await tables.RefreshToken.where({ sessionId })
        .where((row) => row.usedAt.isNull())
        .updateAll({ usedAt: now });
      return {
        id: session.userId,
        sessionId,
        refreshToken: await addRefreshToken(tables, sessionId),
      };
    });
  }

  /** Who sent the request. It asks the database, so a revoked session or a disabled user stops at once. */
  async function authenticate(request: Request): Promise<SessionUser> {
    const token = BEARER.exec(request.get('Authorization') ?? '')?.[1];
    const signedOut = new Problem(401, 'Sign in first');
    if (token === undefined) {
      throw signedOut;
    }
    let sessionId: unknown;
    try {
      const { payload } = await jwtVerify(token, accessKey, {
        algorithms: ['HS256'],
        currentDate: clock(),
      });
      sessionId = payload['sid'];
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        throw signedOut;
      }
      throw error;
    }
    if (typeof sessionId !== 'string') {
      throw signedOut;
    }
    const session = await db.orm.public.Session.where({ id: sessionId }).include('user').first();
    if (!session || session.revokedAt || session.user.disabledAt) {
      throw signedOut;
    }
    return { id: session.userId, sessionId };
  }

  return { open, end, rotate, signAccessToken, authenticate };
}
