import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';
import { linkSchema, textsSchema, topicSchema } from '../notifications.ts';
import { idParams, isoDate, pageInput, pageOf } from './shared.ts';

const userId = idParams.shape.id;

const SentNotificationSchema = z
  .object({
    id: z.int(),
    to: z
      .object({ id: z.int(), name: z.string(), email: z.string() })
      .nullable()
      .meta({ description: 'Null is everybody' }),
    topic: topicSchema,
    texts: textsSchema,
    link: z.string().nullable(),
    sentBy: z.string().nullable().meta({ description: 'Null when that admin is gone' }),
    createdAt: isoDate,
    takenBackAt: isoDate.nullable(),
    readers: z.int().meta({ description: 'How many people read it' }),
  })
  .meta({ id: 'SentNotification' });
export type SentNotification = z.infer<typeof SentNotificationSchema>;

export const listSentNotifications = defineEndpoint({
  id: 'portalNotifications.list',
  method: 'get',
  path: '/admin/notifications',
  summary: 'What the team sent, the newest first',
  tag: 'portal notifications',
  access: { permission: 'notifications:read' },
  query: z.object({ page: pageInput }),
  status: 200,
  response: pageOf(SentNotificationSchema),
});

export const getAudience = defineEndpoint({
  id: 'portalNotifications.audience',
  method: 'get',
  path: '/admin/notifications/audience',
  summary: 'How many people would get a notification now',
  tag: 'portal notifications',
  access: { permission: 'notifications:send' },
  query: z.object({
    topic: topicSchema,
    to: userId.optional().meta({ description: 'One person. Without it, everybody' }),
  }),
  status: 200,
  response: z.object({ people: z.int() }),
});

export const getSentNotification = defineEndpoint({
  id: 'portalNotifications.get',
  method: 'get',
  path: '/admin/notifications/:id',
  summary: 'One notification that the team sent',
  tag: 'portal notifications',
  access: { permission: 'notifications:read' },
  params: idParams,
  status: 200,
  response: SentNotificationSchema,
  problems: { 404: 'Not found' },
});

export const sendNotification = defineEndpoint({
  id: 'portalNotifications.send',
  method: 'post',
  path: '/admin/notifications',
  summary: 'Send to one person or to everybody',
  tag: 'portal notifications',
  access: { permission: 'notifications:send' },
  body: z.object({
    to: z
      .int()
      .min(1)
      .max(2 ** 31 - 1)
      .nullable()
      .meta({ description: 'Null is everybody. It has no default: leaving it out is an error' }),
    topic: topicSchema,
    texts: textsSchema,
    link: linkSchema.nullable().default(null),
  }),
  status: 201,
  response: SentNotificationSchema,
  problems: { 422: 'There is no such person' },
});

export const takeBackNotification = defineEndpoint({
  id: 'portalNotifications.takeBack',
  method: 'post',
  path: '/admin/notifications/:id/take-back',
  summary: 'Remove a notification from every phone',
  tag: 'portal notifications',
  access: { permission: 'notifications:send' },
  params: idParams,
  status: 200,
  response: SentNotificationSchema,
  problems: { 404: 'Not found', 409: 'It was already taken back' },
});
