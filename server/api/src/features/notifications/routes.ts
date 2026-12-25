import {
  countUnread,
  getNotificationSettings,
  listNotifications,
  readAllNotifications,
  readNotification,
  removeNotification,
  updateNotificationSettings,
} from '../../contract/notifications.ts';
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

  mount(countUnread, async ({ user }) => ({ unread: await notifications.countUnread(user.id) }));

  mount(readNotification, async ({ user, params }) => {
    await notifications.read(user.id, params.id);
    return { success: true as const };
  });

  mount(readAllNotifications, async ({ user }) => {
    await notifications.readAll(user.id);
    return { success: true as const };
  });

  mount(removeNotification, async ({ user, params }) => {
    await notifications.remove(user.id, params.id);
    return { success: true as const };
  });

  mount(getNotificationSettings, ({ user }) => notifications.settings(user.id));

  mount(updateNotificationSettings, ({ user, body }) => notifications.choose(user.id, body));
}
