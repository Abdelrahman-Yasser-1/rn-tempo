import { z } from 'zod';

import { NOTIFICATIONS_PAGE_SIZE } from '@features/notifications/constants';
import {
  NotificationSettingsSchema,
  NotificationsPageSchema,
  UnreadCountSchema,
  type NotificationSettings,
} from '@features/notifications/types';
import { request } from '@services/http/request';

const DoneSchema = z.object({ success: z.literal(true) });

/** One page, the newest first. `before` is the `next` of the page above it. */
export function fetchNotifications(before: number | null = null) {
  return request(
    {
      method: 'GET',
      url: '/notifications',
      params: { limit: NOTIFICATIONS_PAGE_SIZE, ...(before === null ? {} : { before }) },
    },
    NotificationsPageSchema,
  );
}

export function fetchUnreadCount() {
  return request({ method: 'GET', url: '/notifications/unread-count' }, UnreadCountSchema);
}

export function readNotification(id: number) {
  return request({ method: 'POST', url: `/notifications/${String(id)}/read` }, DoneSchema);
}

export function readAllNotifications() {
  return request({ method: 'POST', url: '/notifications/read-all' }, DoneSchema);
}

export function removeNotification(id: number) {
  return request({ method: 'DELETE', url: `/notifications/${String(id)}` }, DoneSchema);
}

export function fetchNotificationSettings() {
  return request({ method: 'GET', url: '/notifications/settings' }, NotificationSettingsSchema);
}

export function saveNotificationSettings(data: Readonly<NotificationSettings>) {
  return request(
    { method: 'PUT', url: '/notifications/settings', data },
    NotificationSettingsSchema,
  );
}
