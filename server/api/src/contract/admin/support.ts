import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';
import { supportTopic } from '../support.ts';
import { idParams, isoDate, pageInput, pageOf } from './shared.ts';

export const MESSAGE_STATES = ['open', 'done'] as const;

const SupportMessageSchema = z
  .object({
    id: z.int(),
    from: z
      .object({ id: z.int(), name: z.string(), email: z.string() })
      .meta({ description: 'The email is there so that the team can answer' }),
    topic: supportTopic,
    message: z.string(),
    createdAt: isoDate,
    closedAt: isoDate.nullable().meta({ description: 'Null while it is open' }),
    closedBy: z.string().nullable().meta({ description: 'Null also when that admin is gone' }),
  })
  .meta({ id: 'SupportMessage' });
export type SupportMessage = z.infer<typeof SupportMessageSchema>;

export const listSupportMessages = defineEndpoint({
  id: 'portalSupport.list',
  method: 'get',
  path: '/admin/support/messages',
  summary: 'What people wrote to the team, the newest first',
  tag: 'portal support',
  access: { permission: 'support:read' },
  query: z.object({
    page: pageInput,
    state: z.enum(MESSAGE_STATES).optional(),
    topic: supportTopic.optional(),
  }),
  status: 200,
  response: pageOf(SupportMessageSchema),
});

export const getSupportMessage = defineEndpoint({
  id: 'portalSupport.get',
  method: 'get',
  path: '/admin/support/messages/:id',
  summary: 'One message',
  tag: 'portal support',
  access: { permission: 'support:read' },
  params: idParams,
  status: 200,
  response: SupportMessageSchema,
  problems: { 404: 'Not found' },
});

export const closeSupportMessage = defineEndpoint({
  id: 'portalSupport.close',
  method: 'post',
  path: '/admin/support/messages/:id/close',
  summary: 'Mark a message as done',
  tag: 'portal support',
  access: { permission: 'support:write' },
  params: idParams,
  status: 200,
  response: SupportMessageSchema,
  problems: { 404: 'Not found', 409: 'It is already done' },
});

export const reopenSupportMessage = defineEndpoint({
  id: 'portalSupport.reopen',
  method: 'post',
  path: '/admin/support/messages/:id/reopen',
  summary: 'Open a message again',
  tag: 'portal support',
  access: { permission: 'support:write' },
  params: idParams,
  status: 200,
  response: SupportMessageSchema,
  problems: { 404: 'Not found', 409: 'It is already open' },
});
