import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';

import { LOCK_AFTER_OPTIONS } from '@features/app-lock/constants';
import { useAskPerson } from '@features/app-lock/hooks/useAskPerson';
import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import type { SettingsStackParamList } from '@navigation/types';
import { personCheck } from '@services/secure-storage/personCheck';

/** Logic of the app lock screen: turning it on and off asks first, so nobody else can do it. */
export function useAppLockScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'AppLock'>>();
  const askPerson = useAskPerson();
  const { lockAfter, turnOn, turnOff, setLockAfter, isAsking } = useAppLockStore();
  const [hasFailed, setHasFailed] = useState(false);
  const [hasNoScreenLock, setHasNoScreenLock] = useState(false);

  const toggle = async (shouldBeOn: boolean) => {
    const result = await askPerson(shouldBeOn ? 'setUp' : 'check');
    setHasNoScreenLock(result === 'missing');
    setHasFailed(result === 'failed');
    if (result !== 'passed') {
      return;
    }
    if (shouldBeOn) {
      turnOn();
    } else {
      turnOff();
      await personCheck.clear();
    }
  };

  const onLockAfter = (value: string) => {
    const option = LOCK_AFTER_OPTIONS.find((candidate) => String(candidate) === value);
    if (option !== undefined) {
      setLockAfter(option);
    }
  };

  return {
    isOn: lockAfter !== null,
    isAsking,
    hasNoScreenLock,
    hasFailed,
    lockAfter: String(lockAfter),
    options: LOCK_AFTER_OPTIONS,
    onToggle: (shouldBeOn: boolean) => {
      void toggle(shouldBeOn);
    },
    onLockAfter,
    onBack: navigation.goBack,
  };
}
