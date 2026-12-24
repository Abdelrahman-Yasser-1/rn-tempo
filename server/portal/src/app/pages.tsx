import type { Permission } from 'api/contract/admin/roles.ts';
import type { ReactNode } from 'react';

import type { en } from '../shared/i18n/en.ts';

type Page = {
  /** Below `/`. */
  path: string;
  label: keyof typeof en.nav;
  /** Without it the page is not in the menu, and its address only says so. */
  permission: Permission;
  element: ReactNode;
};

/** The menu, in this order. Whoever signs in lands on the first page that their role may open. */
export const pages: readonly Page[] = [];
