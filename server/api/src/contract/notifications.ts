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
