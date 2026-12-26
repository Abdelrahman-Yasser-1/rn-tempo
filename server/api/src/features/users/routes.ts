import { addUser, updateUser } from '../../contract/users.ts';
import type { Mount } from '../../shared/mount.ts';
import { Problem } from '../../shared/problem.ts';
import { requestLanguage } from '../../shared/language.ts';
import { limitRequests } from '../../shared/rate-limit.ts';
import type { Codes } from '../auth/codes.ts';
import { hashPassword } from '../../shared/secrets.ts';
import { withPhotoUrl } from './photos.ts';
import type { Users } from './users.ts';

export function userRoutes(
  mount: Mount,
  { users, codes }: Readonly<{ users: Users; codes: Codes }>,
) {
  mount(
    addUser,
    async ({ body: { password, ...profile }, request }) => {
      const user = await users.add({ ...profile, passwordHash: await hashPassword(password) });
      await codes.send(user.email, 'register', requestLanguage(request));
      return user;
    },
    limitRequests(20),
  );

  mount(updateUser, async ({ params, body, user, request }) => {
    if (params.id !== user.id) {
      throw new Problem(403, 'You can only change your own profile');
    }
    return withPhotoUrl(request, await users.update(user.id, body));
  });
}
