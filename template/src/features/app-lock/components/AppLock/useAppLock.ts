import { useEffect } from 'react';
import { Keyboard } from 'react-native';

import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import { useAuthStatus } from '@features/auth';
import { appPrivacy } from '@services/app-privacy';
import { logError } from '@services/logger/logger';
import { personCheck } from '@services/secure-storage/personCheck';

/** Connects the lock to the phone and to the session. */
export function useAppLock() {
  const status = useAuthStatus();
  const { isLocked, isCovered, isAsking, lockAfter } = useAppLockStore();
  const isShown = isLocked || isCovered;
  // The lock screen shows nothing private, and the phone's question must not put the cover on top.
  const isContentHidden = lockAfter !== null && !isLocked && !isAsking;

  useEffect(() => {
    const { leave, comeBack } = useAppLockStore.getState();
    const stopLeave = appPrivacy.onLeave(leave);
    const stopReturn = appPrivacy.onReturn(comeBack);
    return () => {
      stopLeave();
      stopReturn();
    };
  }, []);

  useEffect(() => {
    appPrivacy.setContentHidden(isContentHidden);
  }, [isContentHidden]);

  useEffect(() => {
    if (isShown) {
      Keyboard.dismiss();
    }
  }, [isShown]);

  // The lock belongs to the person who turned it on, so it goes with their session.
  useEffect(() => {
    if (status === 'signedOut') {
      useAppLockStore.getState().turnOff();
      personCheck.clear().catch((error: unknown) => {
        logError('Could not forget the person check', error);
      });
    }
  }, [status]);

  return { isShown, isLocked };
}
