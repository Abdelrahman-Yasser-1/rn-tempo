import { z } from 'zod';

/** What an endpoint of the portal can ask for. The API checks it on every request. */
export const PERMISSIONS = [
  'overview:read',
  'users:read',
  'users:disable',
  'users:revoke-sessions',
  'notifications:read',
  'notifications:send',
  'support:read',
  'support:write',
  'config:read',
  'config:write',
  'flags:write',
  'content:read',
  'content:write',
  'content-types:write',
  'audit:read',
  'admins:manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Roles that an owner can give. Only `yarn server create-owner` makes an owner. */
export const GRANTABLE_ROLES = ['admin', 'editor', 'support', 'viewer'] as const;
export const ROLES = ['owner', ...GRANTABLE_ROLES] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  owner: PERMISSIONS,
  admin: [
    'overview:read',
    'users:read',
    'users:disable',
    'users:revoke-sessions',
    'notifications:read',
    'notifications:send',
    'support:read',
    'support:write',
    'config:read',
    'config:write',
    'flags:write',
    'content:read',
    'content:write',
    'content-types:write',
  ],
  editor: ['content:read', 'content:write'],
  support: [
    'users:read',
    'users:revoke-sessions',
    'notifications:read',
    'support:read',
    'support:write',
  ],
  viewer: ['overview:read', 'content:read', 'audit:read'],
};

export const RoleSchema = z.enum(ROLES).meta({ id: 'Role' });
export const PermissionSchema = z.enum(PERMISSIONS).meta({ id: 'Permission' });
export const grantableRole = z.enum(GRANTABLE_ROLES);
