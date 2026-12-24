import type { Endpoint } from '../../shared/endpoint.ts';
import {
  acceptInvite,
  inviteAdmin,
  listAdmins,
  openInvite,
  removeInvite,
  updateAdmin,
} from './admins.ts';
import { readAppConfig, updateAppConfig, updateFlags } from './app-config.ts';
import { getOverview, listAudit } from './reports.ts';
import { getPortalSession, signInToPortal, signOutOfPortal } from './session.ts';
import { disableUser, getUser, listUsers, revokeUserSessions } from './users.ts';

/** Every endpoint of the portal. The app never calls them. */
export const adminEndpoints: readonly Endpoint[] = [
  signInToPortal,
  getPortalSession,
  signOutOfPortal,
  openInvite,
  acceptInvite,
  getOverview,
  listUsers,
  getUser,
  disableUser,
  revokeUserSessions,
  readAppConfig,
  updateAppConfig,
  updateFlags,
  listAdmins,
  updateAdmin,
  inviteAdmin,
  removeInvite,
  listAudit,
];
