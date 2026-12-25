import { listNotifications } from '../../contract/notifications.ts';
import { requestLanguage } from '../../shared/language.ts';
import type { Mount } from '../../shared/mount.ts';
import type { Notifications } from './notifications.ts';

export function notificationRoutes(
  mount: Mount,
  { notifications }: Readonly<{ notifications: Notifications }>,
): void {
  mount(listNotifications, ({ user, query, request }) =>
    notifications.list(user.id, { ...query, language: requestLanguage(request) }),
  );
}
