import {
  forgotPassword,
  getMe,
  login,
  refresh,
  resendCode,
  verifyCode,
} from '../../contract/auth.ts';
import type { Mount } from '../../shared/endpoint.ts';
import { Problem } from '../../shared/problem.ts';
import { limitRequests } from '../../shared/rate-limit.ts';
import type { Users } from '../users/users.ts';
import type { Codes } from './codes.ts';
import { mailLanguage } from './mails.ts';
import { passwordMatches } from '../../shared/secrets.ts';
import type { Sessions } from './sessions.ts';

type AuthDeps = Readonly<{ users: Users; codes: Codes; sessions: Sessions }>;

export function authRoutes(mount: Mount, { users, codes, sessions }: AuthDeps): void {
  const limitCodes = limitRequests(30);

  mount(
    login,
    async ({ body: { username, password, expiresInMins } }) => {
      const user = await users.findByUsername(username);
      const matches = await passwordMatches(user?.passwordHash, password);
      if (!user || !matches || user.disabledAt) {
        throw new Problem(401, 'The username or password is wrong');
      }
      const session = await sessions.open(user.id);
      const accessToken = await sessions.signAccessToken(session, expiresInMins);
      return { ...user, accessToken, refreshToken: session.refreshToken };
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

  mount(getMe, ({ user }) => users.get(user.id));

  mount(
    forgotPassword,
    async ({ body, request }) => {
      await codes.send(body.email, 'reset-password', mailLanguage(request));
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
      retryAfterSec: await codes.send(body.target, body.purpose, mailLanguage(request)),
    }),
    limitCodes,
  );
}
