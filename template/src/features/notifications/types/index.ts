import { z } from 'zod';

/** What the team sent, as the server answers it (`server/api/src/contract/notifications.ts`). */
export const NotificationSchema = z.object({
  id: z.number(),
  title: z.string(),
  body: z.string(),
  /** A path in the app without a slash at the start, such as `settings/theme`. */
  link: z.string().nullable(),
  /** `news` or `account`. Not an enum, so a topic of a newer server does not break the list. */
  topic: z.string(),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
});

export type Notification = z.infer<typeof NotificationSchema>;

export const NotificationsPageSchema = z.object({
  notifications: z.array(NotificationSchema),
  /** The `before` of the next page, or `null` at the end. */
  next: z.number().nullable(),
});

export type NotificationsPage = z.infer<typeof NotificationsPageSchema>;

export const UnreadCountSchema = z.object({ unread: z.number() });

export type UnreadCount = z.infer<typeof UnreadCountSchema>;

export const NotificationSettingsSchema = z.object({ news: z.boolean() });

export type NotificationSettings = z.infer<typeof NotificationSettingsSchema>;
