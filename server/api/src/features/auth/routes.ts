import {
  changePassword,
  deleteAccount,
  forgotPassword,
  getMe,
  login,
  logout,
  refresh,
  resendCode,
  resetPassword,
  setPhoto,
  verifyCode,
} from '../../contract/auth.ts';
import type { Mount } from '../../shared/mount.ts';
import { Problem } from '../../shared/problem.ts';
import { requestLanguage } from '../../shared/language.ts';
import { limitRequests } from '../../shared/rate-limit.ts';
import { withPhotoUrl, type Photos } from '../users/photos.ts';
import type { Users } from '../users/users.ts';
import type { Codes } from './codes.ts';
import type { Passwords } from './passwords.ts';
import type { Sessions } from './sessions.ts';

type AuthDeps = Readonly<{
  users: Users;
  codes: Codes;
  sessions: Sessions;
  passwords: Passwords;
  photos: Photos;
}>;

export function authRoutes(
  mount: Mount,
  { users, codes, sessions, passwords, photos }: AuthDeps,
): void {
  const limitCodes = limitRequests(30);
  /** For somebody who found an unlocked phone. */
  const limitGuesses = limitRequests(10, { failuresOnly: true });

  mount(
    login,
    async ({ body: { username, password, expiresInMins }, request }) => {
      const user = await passwords.signIn(username, password);
      if (!user) {
        throw new Problem(401, 'The username or password is wrong');
      }
      const accessToken = await sessions.signAccessToken(user, expiresInMins);
      return { ...withPhotoUrl(request, user), accessToken };
    },
    limitRequests(10, { failuresOnly: true }),
  );

  mount(refresh, async ({ body }) => {
    const session = await sessions.rotate(body.refreshToken);
    if (!session) {
      throw new Problem(401, 'The session has ended');
    }
    const accessToken = await sessions.signAccessToken(session);
    return { accessToken, refreshToken: session.refreshToken };
  });

  mount(logout, async ({ body }) => {
    await sessions.end(body.refreshToken);
    return { success: true as const };
  });

  mount(getMe, async ({ user, request }) => withPhotoUrl(request, await users.get(user.id)));

  mount(
    setPhoto,
    async ({ user, body, request }) => {
      await photos.set(user.id, body.data);
      return withPhotoUrl(request, await users.get(user.id));
    },
    limitRequests(30),
  );

  mount(
    forgotPassword,
    async ({ body, request }) => {
      await codes.send(body.email, 'reset-password', requestLanguage(request));
      return { success: true as const };
    },
    limitCodes,
  );

  mount(
    verifyCode,
    async ({ body: { target, purpose, code } }) => ({
      success: await codes.verify(target, purpose, code),
    }),
    limitCodes,
  );

  mount(
    resendCode,
    async ({ body, request }) => ({
      success: true as const,
      retryAfterSec: await codes.send(body.target, body.purpose, requestLanguage(request)),
    }),
    limitCodes,
  );

  mount(
    resetPassword,
    async ({ body, request }) => ({
      success: await passwords.reset(body, requestLanguage(request)),
    }),
    limitCodes,
  );

  mount(
    changePassword,
    async ({ user, body, request }) => {
      const session = await passwords.change(user.id, body, requestLanguage(request));
      const accessToken = await sessions.signAccessToken(session);
      return { accessToken, refreshToken: session.refreshToken };
    },
    limitGuesses,
  );

  mount(
    deleteAccount,
    async ({ user, body }) => {
      await passwords.confirm(user.id, body.password, 'password');
      await users.remove(user.id);
      return { success: true as const };
    },
    limitGuesses,
  );
}
