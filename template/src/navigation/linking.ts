import { getStateFromPath } from '@react-navigation/native';
import { Linking } from 'react-native';

import { ENV, isProd } from '@config/env';
import { useAuthStore } from '@features/auth';

import type { MainTabsParamList } from './types';

/** Deep link paths of contract C12. Leaf screens reference these from their static `linking`. */
export const LINK_PATHS = {
  Onboarding: 'onboarding',
  Login: 'login',
  Register: 'register',
  ForgotPassword: 'forgot-password',
  Otp: 'otp',
  Home: 'home',
  ItemsList: 'items',
  ItemCreate: 'items/new',
  ItemDetails: 'items/:itemId',
  ItemEdit: 'items/:itemId/edit',
  // @tempo-feature:cms:start
  WhatsNew: 'whats-new',
  // @tempo-feature:cms:end
  // @tempo-feature:notification-center:start
  Notifications: 'notifications',
  // @tempo-feature:notification-center:end
  Profile: 'profile',
  EditProfile: 'profile/edit',
  Settings: 'settings',
  Language: 'settings/language',
  Theme: 'settings/theme',
  // @tempo-feature:app-icons:start
  AppIcon: 'settings/app-icon',
  // @tempo-feature:app-icons:end
  // @tempo-feature:app-lock:start
  AppLock: 'settings/app-lock',
  // @tempo-feature:app-lock:end
  // @tempo-feature:notification-center:start
  NotificationSettings: 'settings/notifications',
  // @tempo-feature:notification-center:end
  // @tempo-feature:help-center:start
  Help: 'settings/help',
  Contact: 'settings/contact',
  // @tempo-feature:help-center:end
  TextSize: 'settings/text-size',
  About: 'settings/about',
  ChangePassword: 'settings/change-password',
  DeleteAccount: 'settings/delete-account',
  DebugMenu: 'debug',
  NetworkLog: 'debug/network',
  // @tempo-feature:storybook:start
  ComponentList: 'debug/components',
  ComponentPreview: 'debug/components/preview',
  // @tempo-feature:storybook:end
} as const;

const AUTH_PATHS = new Set<string>([
  LINK_PATHS.Onboarding,
  LINK_PATHS.Login,
  LINK_PATHS.Register,
  LINK_PATHS.ForgotPassword,
  LINK_PATHS.Otp,
]);

/** Screens of non-prod builds. A production build does not have them. */
const DEBUG_PATHS = new Set<string>([
  LINK_PATHS.DebugMenu,
  LINK_PATHS.NetworkLog,
  // @tempo-feature:storybook:start
  LINK_PATHS.ComponentList,
  LINK_PATHS.ComponentPreview,
  // @tempo-feature:storybook:end
]);

/** `tempo-dev://` plus `https://<host>` when a host is configured. */
export const linkingPrefixes: string[] = [
  `${ENV.DEEP_LINK_SCHEME}://`,
  ...(ENV.DEEP_LINK_HOST === '' ? [] : [`https://${ENV.DEEP_LINK_HOST}`]),
];

function barePath(path: string): string {
  const [withoutQuery = ''] = path.split(/[?#]/);
  return withoutQuery
    .split('/')
    .filter((segment) => segment !== '')
    .join('/');
}

/** Strips a known prefix and the query string; returns the bare path (`settings/theme`). */
export function toPath(url: string): string | null {
  const prefix = linkingPrefixes.find((candidate) => url.startsWith(candidate));
  return prefix === undefined ? null : barePath(url.slice(prefix.length));
}

/** Whether a bare path (`items/5`) matches one of the deep link paths above. */
export function isKnownLinkPath(path: string): boolean {
  const segments = path.split('/');
  return Object.values(LINK_PATHS).some((pattern) => {
    const parts = pattern.split('/');
    return (
      parts.length === segments.length &&
      parts.every((part, index) => part.startsWith(':') || part === segments[index])
    );
  });
}

/** Whether a path is reachable while signed out: auth screens, the empty root path, the debug screens. */
export function isPublicPath(path: string): boolean {
  return path === '' || AUTH_PATHS.has(path) || (!isProd && DEBUG_PATHS.has(path));
}

// #region intercept-link
/**
 * Applies the protected-link policy to an incoming URL: when signed out, a protected link is parked
 * in `pendingLink` and `null` is returned so the user lands on Login instead.
 */
export function interceptLink(url: string | null | undefined): string | null {
  if (url === null || url === undefined) {
    return null;
  }
  const { status, setPendingLink } = useAuthStore.getState();
  if (status === 'signedIn') {
    return url;
  }
  const path = toPath(url);
  if (path === null || isPublicPath(path)) {
    return url;
  }
  // Only a production build gets here with a debug path. It has no such screen, so nothing is parked.
  if (DEBUG_PATHS.has(path)) {
    return null;
  }
  setPendingLink(url);
  return null;
}
// #endregion intercept-link

// React Navigation's own "open this URL" callback, captured in `subscribe` so a parked link can be
// replayed through the normal deep link pipeline once the user signs in.
let emitLink: ((url: string) => void) | undefined;

/** Replays the parked deep link, if any. Returns whether one was emitted. */
export function resumePendingLink(): boolean {
  const { pendingLink, setPendingLink } = useAuthStore.getState();
  if (pendingLink === null || emitLink === undefined) {
    return false;
  }
  setPendingLink(null);
  emitLink(pendingLink);
  return true;
}

let stopResuming: (() => void) | undefined;

/**
 * Starts replaying the parked link whenever the session becomes `signedIn`. The replay is deferred
 * one macrotask so the protected navigator group has mounted. Idempotent; returns a stop function.
 */
export function startPendingLinkResume(): () => void {
  stopResuming ??= useAuthStore.subscribe((state, previous) => {
    if (state.status === 'signedIn' && previous.status !== 'signedIn') {
      setTimeout(resumePendingLink, 0);
    }
  });
  return () => {
    stopResuming?.();
    stopResuming = undefined;
  };
}

type LinkState = ReturnType<typeof getStateFromPath>;

const TAB_BY_FOLDER = new Map<string, keyof MainTabsParamList>([
  ['profile', 'ProfileTab'],
  ['settings', 'SettingsTab'],
]);

/** The tab below a screen that a link opened: the first part of its path names it. */
function tabOf(path: string): keyof MainTabsParamList {
  const [first = ''] = path.split('/');
  return TAB_BY_FOLDER.get(first) ?? 'HomeTab';
}

// #region link-state
/**
 * The screens that a link opens. A screen above the tabs gets its tab below it, so that Back has
 * somewhere to go when the link started the app. In a running app React Navigation takes only the
 * top one and opens it above what is there.
 */
function getLinkState(...[path, options]: Parameters<typeof getStateFromPath>): LinkState {
  // Without the first screen of `config`, or it would lie below the sign-in screens too.
  const state = getStateFromPath(path, options && { ...options, initialRouteName: undefined });
  const [opened, ...others] = state?.routes ?? [];
  const bare = barePath(path);
  const isAboveTabs = isKnownLinkPath(bare) && !isPublicPath(bare) && opened?.name !== 'Main';
  if (opened === undefined || others.length > 0 || !isAboveTabs) {
    return state;
  }
  const main = { name: 'Main', state: { routes: [{ name: tabOf(bare) }] } };
  return { index: 1, routes: [main, opened] };
}
// #endregion link-state

/** Linking options for the static `Navigation` component (paths come from each screen's `linking`). */
export const linking = {
  enabled: true,
  prefixes: linkingPrefixes,
  config: { initialRouteName: 'Main' },
  getStateFromPath: getLinkState,
  async getInitialURL(): Promise<string | null> {
    return interceptLink(await Linking.getInitialURL());
  },
  subscribe(listener: (url: string) => void): () => void {
    emitLink = listener;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const next = interceptLink(url);
      if (next !== null) {
        listener(next);
      }
    });
    return () => {
      emitLink = undefined;
      subscription.remove();
    };
  },
} as const;
