import type { Permission } from 'api/contract/admin/roles.ts';
import type { ReactNode } from 'react';

import { AdminsPage } from '../features/admins/AdminsPage.tsx';
import { AppSettingsPage } from '../features/app-settings/AppSettingsPage.tsx';
import { AuditPage } from '../features/audit/AuditPage.tsx';
import { FlagsPage } from '../features/flags/FlagsPage.tsx';
import { OverviewPage } from '../features/overview/OverviewPage.tsx';
import { UserPage } from '../features/users/UserPage.tsx';
import { UsersPage } from '../features/users/UsersPage.tsx';
import type { en } from '../shared/i18n/en.ts';

type Page = {
  /** Below `/`. */
  path: string;
  /** Its name in the menu. A page without one is reached from another page. */
  label?: keyof typeof en.nav;
  /** Without it the page is not in the menu, and its address only says so. */
  permission: Permission;
  element: ReactNode;
};

/** The menu, in this order. Whoever signs in lands on the first page that their role may open. */
export const pages: readonly Page[] = [
  {
    path: 'overview',
    label: 'overview',
    permission: 'overview:read',
    element: <OverviewPage />,
  },
  { path: 'users', label: 'users', permission: 'users:read', element: <UsersPage /> },
  { path: 'users/:id', permission: 'users:read', element: <UserPage /> },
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
