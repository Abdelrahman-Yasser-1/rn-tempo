import { useCallback, useEffect, useState } from 'react';

import { useAskPerson } from '@features/app-lock/hooks/useAskPerson';
import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import { useLogout } from '@features/auth';

/** Asks by itself when the lock screen shows and when a person comes back to it. */
export function useLockScreen(isPlain: boolean) {
  const askPerson = useAskPerson();
  const logout = useLogout();
  const askCount = useAppLockStore((state) => state.askCount);
  const [hasFailed, setHasFailed] = useState(false);
  const [hasNoScreenLock, setHasNoScreenLock] = useState(false);

  const ask = useCallback(
    () =>
      askPerson('check').then((result) => {
        setHasNoScreenLock(result === 'missing');
        setHasFailed(result === 'failed');
        if (result === 'passed') {
          useAppLockStore.getState().open();
        }
        return result;
      }),
    [askPerson],
  );

  useEffect(() => {
    if (!isPlain) {
      void ask();
    }
  }, [ask, askCount, isPlain]);

  return {
    hasNoScreenLock,
    hasFailed,
    onUnlock: () => {
      void ask();
    },
    onLogout: () => {
      void logout();
    },
  };
}
