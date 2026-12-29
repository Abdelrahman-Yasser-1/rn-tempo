import type { Endpoint } from '../endpoint.ts';
import {
  acceptInvite,
  inviteAdmin,
  listAdmins,
  openInvite,
  removeInvite,
  updateAdmin,
} from './admins.ts';
import { readAppConfig, updateAppConfig, updateFlags, updateThemes } from './app-config.ts';
import {
  addContentType,
  listContentTypes,
  removeContentType,
  updateContentType,
} from './content-types.ts';
import {
  addEntry,
  listEntries,
  listVersions,
  readVersion,
  publishEntry,
  readEntry,
  removeEntry,
  restoreEntry,
  saveEntry,
  unpublishEntry,
} from './content.ts';
import { uploadMedia } from './media.ts';
import {
  getAudience,
  getSentNotification,
  listSentNotifications,
  sendNotification,
  takeBackNotification,
} from './notifications.ts';
import { getOverview, listAudit } from './reports.ts';
import { getPortalSession, signInToPortal, signOutOfPortal } from './session.ts';
import {
  closeSupportMessage,
  getSupportMessage,
  listSupportMessages,
  reopenSupportMessage,
} from './support.ts';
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
  listSentNotifications,
  getAudience,
  getSentNotification,
  sendNotification,
  takeBackNotification,
  listSupportMessages,
  getSupportMessage,
  closeSupportMessage,
  reopenSupportMessage,
  readAppConfig,
  updateAppConfig,
  updateFlags,
  updateThemes,
  listEntries,
  readEntry,
  listVersions,
  readVersion,
  addEntry,
  saveEntry,
  publishEntry,
  unpublishEntry,
  restoreEntry,
  removeEntry,
  uploadMedia,
  listContentTypes,
  addContentType,
  updateContentType,
  removeContentType,
  listAdmins,
  updateAdmin,
  inviteAdmin,
  removeInvite,
  listAudit,
];
