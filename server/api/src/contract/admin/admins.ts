import { z } from 'zod';

import { defineEndpoint } from '../../shared/endpoint.ts';
import { emailInput } from '../users.ts';
import { grantableRole, RoleSchema } from './roles.ts';
import { codeInput } from './session.ts';
import { idParams, isoDate } from './shared.ts';

export const adminNameInput = z.string().trim().min(2).max(100);
/** Long instead of complicated, as NIST advises. */
export const adminPasswordInput = z.string().min(12).max(200);
const inviteToken = z.string().min(20).max(100);

const AdminSchema = z
  .object({
    id: z.int(),
    name: z.string(),
    email: z.string(),
    role: RoleSchema,
    disabled: z.boolean(),
    createdAt: isoDate,
  })
  .meta({ id: 'Admin' });

const InviteSchema = z
  .object({ id: z.int(), email: z.string(), role: RoleSchema, expiresAt: isoDate })
  .meta({ id: 'Invite' });

export const listAdmins = defineEndpoint({
  id: 'admins.list',
  method: 'get',
  path: '/admin/admins',
  summary: 'Everyone who may use the portal, and the open invites',
  tag: 'admins',
  access: { permission: 'admins:manage' },
  status: 200,
  response: z.object({ admins: z.array(AdminSchema), invites: z.array(InviteSchema) }),
});

export const updateAdmin = defineEndpoint({
  id: 'admins.update',
  method: 'patch',
  path: '/admin/admins/:id',
  summary: 'Change the role, or disable the account',
  tag: 'admins',
  access: { permission: 'admins:manage' },
  params: idParams,
  body: z.object({ role: grantableRole.optional(), disabled: z.boolean().optional() }),
  status: 200,
  response: AdminSchema,
  problems: { 404: 'Not found', 409: 'It is an owner. Only the command line changes those' },
});

export const inviteAdmin = defineEndpoint({
  id: 'invites.add',
  method: 'post',
  path: '/admin/invites',
  summary: 'Send an invite. For an existing admin it resets the password and second factor',
  tag: 'admins',
  access: { permission: 'admins:manage' },
  body: z.object({ email: emailInput, role: grantableRole }),
  status: 201,
  response: InviteSchema,
  problems: { 409: 'It is an owner', 502: 'The mail was not sent. Try again' },
});

export const removeInvite = defineEndpoint({
  id: 'invites.remove',
  method: 'delete',
  path: '/admin/invites/:id',
  summary: 'Withdraw an invite',
  tag: 'admins',
  access: { permission: 'admins:manage' },
  params: idParams,
  status: 200,
  response: z.object({}),
  problems: { 404: 'Not found' },
});

export const openInvite = defineEndpoint({
  id: 'invites.open',
  method: 'post',
  path: '/admin/invites/open',
  summary: 'Read an invite, with the key for the authenticator app',
  tag: 'portal',
  access: 'portal',
  body: z.object({ token: inviteToken }),
  status: 200,
  response: z.object({
    email: z.string(),
    role: RoleSchema,
    key: z.string().meta({ description: 'To type into the authenticator app' }),
    uri: z.string().meta({ description: 'To show as a QR code' }),
  }),
  problems: { 404: 'The invite was used, withdrawn or is too old', 429: 'Too many requests' },
});

export const acceptInvite = defineEndpoint({
  id: 'invites.accept',
  method: 'post',
  path: '/admin/invites/accept',
  summary: 'Create the account. A code proves that the authenticator app is set up',
  tag: 'portal',
  access: 'portal',
  body: z.object({
    token: inviteToken,
    name: adminNameInput,
    password: adminPasswordInput,
    code: codeInput,
  }),
  status: 201,
  response: z.object({ email: z.string() }),
  problems: {
    404: 'The invite was used, withdrawn or is too old',
    422: 'The code is wrong',
    429: 'Too many requests',
  },
});
