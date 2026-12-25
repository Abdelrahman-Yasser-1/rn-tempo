import { z } from 'zod';

import { defineEndpoint } from './endpoint.ts';

/** What a message can be about. The app has a text for each. */
export const SUPPORT_TOPICS = ['account', 'bug', 'idea', 'other'] as const;
export const supportTopic = z.enum(SUPPORT_TOPICS);

/** How many messages one person can send in an hour. */
export const MESSAGES_PER_HOUR = 5;

export const sendSupportMessage = defineEndpoint({
  id: 'support.send',
  method: 'post',
  path: '/support/messages',
  summary: 'Write to the team',
  tag: 'support',
  access: 'user',
  body: z.object({
    topic: supportTopic,
    message: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      // PostgreSQL cannot keep it in a text.
      .refine((text) => !text.includes('\0'), 'has a character that is not allowed')
      .meta({ description: 'Plain text. Never draw it as HTML' }),
  }),
  status: 200,
  response: z.object({ success: z.literal(true) }),
  problems: { 429: `More than ${MESSAGES_PER_HOUR} messages in an hour` },
});
