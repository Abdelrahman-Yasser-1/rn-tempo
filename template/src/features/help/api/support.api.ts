import { request } from '@services/http/request';

import { ContactResponseSchema, type ContactMessage } from './schemas';

/** Writes to the team. The answer comes by email, so there is nothing to read back. */
export function sendMessage({ topic, message }: Readonly<ContactMessage>) {
  return request(
    { method: 'POST', url: '/support/messages', data: { topic, message } },
    ContactResponseSchema,
  );
}
