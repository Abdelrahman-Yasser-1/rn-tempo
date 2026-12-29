import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';
import { isoDate, pageInput, pageOf } from './shared.ts';

export const getOverview = defineEndpoint({
  id: 'overview.get',
  method: 'get',
  path: '/admin/overview',
  summary: 'The first page of the portal, in numbers',
  tag: 'reports',
  access: { permission: 'overview:read' },
  status: 200,
  response: z
    .object({
      users: z.int(),
      newUsers: z.int().meta({ description: 'In the last seven days' }),
      disabledUsers: z.int(),
      publishedEntries: z
        .int()
        .optional()
        .meta({ description: 'Not known when the team writes content in Strapi' }),
      maintenance: z.boolean(),
      changedFlags: z.int(),
    })
    .meta({ id: 'Overview' }),
});

/** Everything that is written down. The portal has a text for each one. */
export const AUDIT_ACTIONS = [
  'user.disable',
  'user.enable',
  'user.sign-out',
  'notification.send',
  'notification.take-back',
  'support.close',
  'support.reopen',
  'config.update',
  'flags.update',
  'themes.update',
  'admin.sign-in',
  'admin.lock',
  'admin.update',
  'admin.create-owner',
  'invite.add',
  'invite.remove',
  'invite.accept',
  'content.add',
  'content.save',
  'content.publish',
  'content.unpublish',
  'content.restore',
  'content.remove',
  'media.add',
  'content-type.add',
  'content-type.update',
  'content-type.remove',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const listAudit = defineEndpoint({
  id: 'audit.list',
  method: 'get',
  path: '/admin/audit',
  summary: 'Who changed what, newest first',
  tag: 'reports',
  access: { permission: 'audit:read' },
  query: z.object({ page: pageInput }),
  status: 200,
  response: pageOf(
    z
      .object({
        id: z.int(),
        at: isoDate,
        admin: z.string(),
        action: z.string(),
        target: z.string(),
        changes: z.record(z.string(), z.object({ from: z.unknown(), to: z.unknown() })),
      })
      .meta({ id: 'AuditEntry' }),
  ),
});
