/** Seconds away until the app locks. */
export const LOCK_AFTER_OPTIONS = [0, 60, 300, 900] as const;

export type LockAfter = (typeof LOCK_AFTER_OPTIONS)[number];

/** Long enough to copy a code from another app. */
export const DEFAULT_LOCK_AFTER: LockAfter = 60;
