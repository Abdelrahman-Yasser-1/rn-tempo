import { z } from 'zod';

import { MESSAGE_MAX_LENGTH, TOPICS } from '@features/help/constants';

// t('contact.topicRequired', { ns: 'help', defaultValue: 'Choose a topic.' })
// t('contact.messageRequired', { ns: 'help', defaultValue: 'Write a message.' })

/** The form, and the body of the request. The server cuts spaces around the message too. */
export const ContactSchema = z.object({
  topic: z.enum(TOPICS, 'help:contact.topicRequired'),
  message: z.string().trim().min(1, 'help:contact.messageRequired').max(MESSAGE_MAX_LENGTH),
});

export const ContactResponseSchema = z.object({ success: z.literal(true) });

export type ContactMessage = z.infer<typeof ContactSchema>;
