import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';
import { emailInput } from '../users.ts';
import { PermissionSchema, RoleSchema } from './roles.ts';

export const codeInput = z.string().regex(/^\d{6}$/, 'needs six numbers');

const SessionSchema = z
  .object({
    id: z.int(),
    name: z.string(),
    email: z.string(),
    role: RoleSchema,
    permissions: z.array(PermissionSchema),
    strapiUrl: z
      .url()
      .optional()
      .meta({ description: 'Where the team writes content, if that is not the portal' }),
  })
  .meta({ id: 'PortalSession' });

export const signInToPortal = defineEndpoint({
  id: 'portal.signIn',
  method: 'post',
  path: '/admin/session',
  summary: 'Sign in to the portal. Five wrong tries lock the account for 15 minutes',
  tag: 'portal',
  access: 'portal',
  body: z.object({ email: emailInput, password: z.string().min(1).max(200), code: codeInput }),
  status: 200,
  response: SessionSchema,
  problems: {
    401: 'Something is wrong, or the account is locked. The answer does not say what',
    429: 'Too many requests',
  },
});

export const getPortalSession = defineEndpoint({
  id: 'portal.session',
  method: 'get',
  path: '/admin/session',
  summary: 'Who is signed in, and what they may do',
  tag: 'portal',
  access: 'admin',
  status: 200,
  response: SessionSchema,
});

export const signOutOfPortal = defineEndpoint({
  id: 'portal.signOut',
  method: 'delete',
  path: '/admin/session',
  summary: 'Sign out',
  tag: 'portal',
  access: 'admin',
  status: 200,
  response: z.object({}),
});
