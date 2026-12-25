import type { AppDeps } from '../../app.ts';
import { MESSAGES_PER_HOUR, sendSupportMessage } from '../../contract/support.ts';
import type { Authenticate, Mount } from '../../shared/mount.ts';
import { limitRequests } from '../../shared/rate-limit.ts';

const HOUR_MS = 60 * 60 * 1000;

export function supportRoutes(
  mount: Mount,
  { db, authenticate }: Pick<AppDeps, 'db'> & Readonly<{ authenticate: Authenticate }>,
): void {
  mount(
    sendSupportMessage,
    async ({ user, body }) => {
      await db.orm.public.SupportMessage.create({ ...body, userId: user.id });
      return { success: true as const };
    },
    // Per person and not per address: a whole office can write, and a second phone does not help.
    limitRequests(MESSAGES_PER_HOUR, {
      windowMs: HOUR_MS,
      keyOf: async (request) => `user:${(await authenticate(request)).id}`,
    }),
  );
}
