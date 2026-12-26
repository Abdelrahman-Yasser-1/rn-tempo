import { useAppLockStore } from '@features/app-lock';

/** Bootstrap step: locks the app before its first screen, when a signed-in person wants that. */
export function initAppLock(): Promise<void> {
  useAppLockStore.getState().load();
  return Promise.resolve();
}
