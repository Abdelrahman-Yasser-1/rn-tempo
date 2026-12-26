import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import { personCheck, type PersonCheckResult } from '@services/secure-storage/personCheck';

/** Lets the phone ask who is there. `setUp` also makes the entry that later checks need. */
export function useAskPerson() {
  const { t } = useTranslation('app-lock');

  return useCallback(
    async (question: 'check' | 'setUp'): Promise<PersonCheckResult> => {
      const { setAsking } = useAppLockStore.getState();
      setAsking(true);
      const result = await personCheck[question]({ title: t('prompt'), cancel: t('cancel') });
      setAsking(false);
      return result;
    },
    [t],
  );
}
