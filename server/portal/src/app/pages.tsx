import type { Permission } from 'api/contract/admin/roles.ts';
import type { ReactNode } from 'react';

import { AdminsPage } from '../features/admins/AdminsPage.tsx';
import { AppSettingsPage } from '../features/app-settings/AppSettingsPage.tsx';
import { AuditPage } from '../features/audit/AuditPage.tsx';
import { ContentTypePage } from '../features/content-types/ContentTypePage.tsx';
import { ContentTypesPage } from '../features/content-types/ContentTypesPage.tsx';
import { ContentPage } from '../features/content/ContentPage.tsx';
import { EntryPage } from '../features/content/EntryPage.tsx';
import { FlagsPage } from '../features/flags/FlagsPage.tsx';
import { ComposePage } from '../features/notifications/ComposePage.tsx';
import { NotificationPage } from '../features/notifications/NotificationPage.tsx';
import { NotificationsPage } from '../features/notifications/NotificationsPage.tsx';
import { OverviewPage } from '../features/overview/OverviewPage.tsx';
import { MessagePage } from '../features/support/MessagePage.tsx';
import { SupportPage } from '../features/support/SupportPage.tsx';
import { UserPage } from '../features/users/UserPage.tsx';
import { UsersPage } from '../features/users/UsersPage.tsx';
import type { en } from '../shared/i18n/en.ts';

export type PortalPage = {
  /** Below `/`. */
  path: string;
  /** Its name in the menu. A page without one is reached from another page. */
  label?: keyof typeof en.nav;
  /** Without it the page is not in the menu, and its address only says so. */
  permission: Permission;
  element: ReactNode;
  /** The portal does not have it when the team writes content in Strapi. */
  builtInContent?: true;
};

/** The menu, in this order. Whoever signs in lands on the first page that their role may open. */
export const pages: readonly PortalPage[] = [
  {
    path: 'overview',
    label: 'overview',
    permission: 'overview:read',
    element: <OverviewPage />,
  },
  { path: 'users', label: 'users', permission: 'users:read', element: <UsersPage /> },
  { path: 'users/:id', permission: 'users:read', element: <UserPage /> },
  {
    path: 'notifications',
    label: 'notifications',
    permission: 'notifications:read',
    element: <NotificationsPage />,
  },
  {
    path: 'notifications/new',
    permission: 'notifications:send',
    element: <ComposePage />,
  },
  {
    path: 'notifications/:id',
    permission: 'notifications:read',
    element: <NotificationPage />,
  },
  {
    path: 'support',
    label: 'support',
    permission: 'support:read',
    element: <SupportPage />,
  },
  {
    path: 'support/:id',
    permission: 'support:read',
    element: <MessagePage />,
  },
  {
    path: 'content',
    label: 'content',
    permission: 'content:read',
    element: <ContentPage />,
    builtInContent: true,
  },
  {
    path: 'content/:id',
    permission: 'content:read',
    element: <EntryPage />,
    builtInContent: true,
  },
  {
    path: 'content-types',
    label: 'contentTypes',
    permission: 'content-types:write',
    element: <ContentTypesPage />,
    builtInContent: true,
  },
  {
    path: 'content-types/:name',
    permission: 'content-types:write',
    element: <ContentTypePage />,
    builtInContent: true,
  },
  {
    path: 'app-settings',
    label: 'appSettings',
    permission: 'config:write',
    element: <AppSettingsPage />,
  },
  { path: 'flags', label: 'flags', permission: 'flags:write', element: <FlagsPage /> },
  { path: 'admins', label: 'admins', permission: 'admins:manage', element: <AdminsPage /> },
  { path: 'audit', label: 'audit', permission: 'audit:read', element: <AuditPage /> },
];
