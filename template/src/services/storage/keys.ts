import { APP_BUNDLE_ID } from '@config/constants';

/** MMKV keys (contract C15). Renaming a shipped key needs a migration. */
export const STORAGE_KEYS = {
  /** Theme mode: `system`, `light` or `dark`. */
  theme: 'app.theme',
  /** Brand palette: `default`, `sapphire`, `amber`, `orchid`, or the id of a theme of the server. */
  palette: 'app.palette',
  // @tempo-feature:remote-themes:start
  /** The themes that the server sent last, as JSON; absent means only those of the app. */
  themes: 'app.themes',
  // @tempo-feature:remote-themes:end
  /** Text size multiplier: `0.9`, `1`, `1.15` or `1.3`; absent means `1`. */
  fontScale: 'app.font-scale',
  language: 'app.language',
  /** The language that the app restarted for at a start, so it never restarts twice for the same one. */
  directionRestart: 'app.direction-restart',
  onboardingCompleted: 'app.onboarding-completed',
  /** Set on first launch; its absence with tokens present means a reinstall. */
  installMarker: 'app.install-marker',
  /** Non-prod only: debug-menu API base URL override, applied after a restart. */
  apiBaseUrlOverride: 'app.api-base-url-override',
  // The debug menu's `app.api-source` and `app.backend-url` are not listed here on purpose: they live in
  // `@services/http/apiSource`, which only `__DEV__` code requires, so release bundles never carry them.
  /** User opted out of crash reports (Settings); absent means shared. */
  crashReportsOptOut: 'app.crash-reports-opt-out',
  /** The newest version whose "New version available" message was answered. */
  updateNoticeVersion: 'app.update-notice-version',
  // @tempo-feature:app-lock:start
  /** Seconds away until the app locks: `0`, `60`, `300` or `900`; absent means the lock is off. */
  lockAfter: 'app.lock-after',
  // @tempo-feature:app-lock:end
  /** Prefix for Zustand persisted stores: `zustand.<store-name>`. */
  zustandPrefix: 'zustand.',
  /** Prefix for debug-menu feature flag overrides: `flags.override.<flag>`. */
  flagOverridePrefix: 'flags.override.',
  // @tempo-feature:dynamic-forms:start
  /** Prefix of saved form drafts: `forms.draft.<key>` (never sensitive or file fields). */
  formsDraftPrefix: 'forms.draft.',
  /** Names of the saved drafts, so sign-out can delete them all. */
  formsDraftIndex: 'forms.draft-index',
  // @tempo-feature:dynamic-forms:end
} as const;

/**
 * MMKV instance ids by area (contract C15). Ids are never derived from the environment: dev,
 * staging and prod are different bundle ids, so their sandboxes (and files) are already separate
 * on a device. Renaming a shipped id would orphan the user's data, so these stay stable.
 */
export const STORAGE_AREA_IDS = {
  /** Default area: settings, flags, persisted stores. Survives sign-out. */
  app: 'app-storage',
  /** Disposable data; safe to `clearAll()` on sign-out. */
  cache: 'app-cache',
} as const;

/** Keychain services (contract C15), namespaced by bundle id. */
export const KEYCHAIN_SERVICES = {
  mmkvKey: `${APP_BUNDLE_ID}.mmkv-key`,
  authTokens: `${APP_BUNDLE_ID}.auth-tokens`,
  personCheck: `${APP_BUNDLE_ID}.person-check`, // @tempo-feature:app-lock
} as const;
