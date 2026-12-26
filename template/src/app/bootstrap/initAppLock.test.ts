import { useAppLockStore } from '@features/app-lock';
import { useAuthStore } from '@features/auth';
import { STORAGE_KEYS } from '@services/storage/keys';
import { initStorage, storage } from '@services/storage/storage';

import { initAppLock } from './initAppLock';

beforeEach(async () => {
  await initStorage();
  storage.clearAll();
});

test('AC-2: a signed-in person starts at the lock', async () => {
  useAuthStore.setState({ status: 'signedIn' });
  storage.setString(STORAGE_KEYS.lockAfter, '300');
  await initAppLock();
  expect(useAppLockStore.getState()).toMatchObject({ lockAfter: 300, isLocked: true });
});

test('AC-2: the sign-in form is never behind the lock', async () => {
  useAuthStore.setState({ status: 'signedOut' });
  storage.setString(STORAGE_KEYS.lockAfter, '300');
  await initAppLock();
  expect(useAppLockStore.getState().isLocked).toBe(false);
});
