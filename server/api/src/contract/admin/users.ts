import { z } from 'zod';

import { defineEndpoint } from '../../shared/endpoint.ts';
import { idParams, isoDate, pageInput, pageOf } from './shared.ts';

const PortalUserSchema = z
  .object({
    id: z.int(),
    username: z.string(),
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    emailVerified: z.boolean(),
    disabled: z.boolean(),
    createdAt: isoDate,
  })
  .meta({ id: 'PortalUser' });

export const listUsers = defineEndpoint({
  id: 'portalUsers.list',
  method: 'get',
  path: '/admin/users',
  summary: 'Search the users of the app by name, username or email',
  tag: 'portal users',
  access: { permission: 'users:read' },
  query: z.object({ search: z.string().trim().max(100).default(''), page: pageInput }),
  status: 200,
  response: pageOf(PortalUserSchema),
});

export const getUser = defineEndpoint({
  id: 'portalUsers.get',
  method: 'get',
  path: '/admin/users/:id',
  summary: 'One user, and on how many devices they are signed in',
  tag: 'portal users',
  access: { permission: 'users:read' },
  params: idParams,
  status: 200,
  response: PortalUserSchema.extend({ activeSessions: z.int() }).meta({ id: 'PortalUserDetail' }),
  problems: { 404: 'Not found' },
});

export const disableUser = defineEndpoint({
  id: 'portalUsers.update',
  method: 'patch',
  path: '/admin/users/:id',
  summary: 'Disable a user, or allow them again. Disabling signs them out everywhere',
  tag: 'portal users',
  access: { permission: 'users:disable' },
  params: idParams,
  body: z.object({ disabled: z.boolean() }),
  status: 200,
  response: PortalUserSchema,
  problems: { 404: 'Not found' },
});

export const revokeUserSessions = defineEndpoint({
  id: 'portalUsers.revokeSessions',
  method: 'delete',
  path: '/admin/users/:id/sessions',
  summary: 'Sign a user out on every device',
  tag: 'portal users',
  access: { permission: 'users:revoke-sessions' },
  params: idParams,
  status: 200,
  response: z.object({ revoked: z.int() }),
  problems: { 404: 'Not found' },
});
