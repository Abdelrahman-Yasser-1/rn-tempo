import { z } from 'zod';

import { DEFAULT_LOCALE, LOCALES } from './content.ts';
import { defineEndpoint } from './endpoint.ts';

const MAX_ID = 2 ** 31 - 1;

/** `news` can be switched off by each person. `account` always arrives. */
export const TOPICS = ['news', 'account'] as const;
export const topicSchema = z.enum(TOPICS);
export type Topic = z.infer<typeof topicSchema>;

const text = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(1000),
});

/** A language has a title and a text, or nothing. English is always there: it fills the gaps. */
export const textsSchema = z
  .partialRecord(z.enum(LOCALES), text)
  .refine((texts) => texts[DEFAULT_LOCALE] !== undefined, {
    path: [DEFAULT_LOCALE],
    message: 'is required',
  });
export type NotificationTexts = z.infer<typeof textsSchema>;

/**
 * A path inside the app, never a website: words of letters, digits, `-` and `_` with single slashes
 * between them. The app has the same rule for a push message, and ignores a path it does not know.
 */
export const linkSchema = z
  .string()
  .max(200)
  .regex(/^[\w-]+(?:\/[\w-]+)*$/);

export const NotificationSchema = z
  .object({
    id: z.int(),
    title: z.string(),
    body: z.string(),
    link: z
      .string()
      .nullable()
      .meta({ description: 'A path in the app without a slash at the start: `items/5`' }),
    topic: topicSchema,
    read: z.boolean(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Notification' });

export const listNotifications = defineEndpoint({
  id: 'notifications.list',
  method: 'get',
  path: '/notifications',
  summary: 'What was sent to this person or to everybody, the newest first',
  tag: 'notifications',
  access: 'user',
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    before: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_ID)
      .optional()
      .meta({ description: '`next` of the previous page' }),
  }),
  status: 200,
  response: z
    .object({
      notifications: z.array(NotificationSchema),
      next: z.int().nullable().meta({ description: 'The `before` of the next page, or null' }),
    })
    .meta({ id: 'NotificationPage' }),
});

const byId = z.object({ id: z.coerce.number().int().min(1).max(MAX_ID) });
const done = z.object({ success: z.literal(true) });
const NOT_THERE = { 404: 'This person has no such notification' };

export const countUnread = defineEndpoint({
  id: 'notifications.unreadCount',
  method: 'get',
  path: '/notifications/unread-count',
  summary: 'How many notifications this person did not read yet',
  tag: 'notifications',
  access: 'user',
  status: 200,
  response: z.object({ unread: z.int() }),
});

export const readNotification = defineEndpoint({
  id: 'notifications.read',
  method: 'post',
  path: '/notifications/:id/read',
  summary: 'Mark one as read',
  tag: 'notifications',
  access: 'user',
  params: byId,
  status: 200,
  response: done,
  problems: NOT_THERE,
});

export const readAllNotifications = defineEndpoint({
  id: 'notifications.readAll',
  method: 'post',
  path: '/notifications/read-all',
  summary: 'Mark all as read',
  tag: 'notifications',
  access: 'user',
  status: 200,
  response: done,
});

export const removeNotification = defineEndpoint({
  id: 'notifications.remove',
  method: 'delete',
  path: '/notifications/:id',
  summary: 'Remove one from the list of this person. Everybody else keeps it',
  tag: 'notifications',
  access: 'user',
  params: byId,
  status: 200,
  response: done,
  problems: NOT_THERE,
});

const settings = z.object({
  news: z.boolean().meta({ description: 'Whether the topic `news` arrives' }),
});

export const getNotificationSettings = defineEndpoint({
  id: 'notifications.settings',
  method: 'get',
  path: '/notifications/settings',
  summary: 'What this person wants to get',
  tag: 'notifications',
  access: 'user',
  status: 200,
  response: settings,
});

export const updateNotificationSettings = defineEndpoint({
  id: 'notifications.updateSettings',
  method: 'put',
  path: '/notifications/settings',
  summary: 'Choose what to get. The topic `account` always arrives',
  tag: 'notifications',
  access: 'user',
  body: settings,
  status: 200,
  response: settings,
});
