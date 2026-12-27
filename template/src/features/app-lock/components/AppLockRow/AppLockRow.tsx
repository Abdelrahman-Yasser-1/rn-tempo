import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import type { SettingsStackParamList } from '@navigation/types';
import { ListItem } from '@shared/components';

/** Settings row that says whether the lock is on and opens its screen. */
export function AppLockRow() {
  const { t } = useTranslation('app-lock');
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'Settings'>>();
  const isOn = useAppLockStore((state) => state.lockAfter !== null);

  return (
    <ListItem
      title={t('title')}
      subtitle={isOn ? t('on') : t('off')}
      leading={{ type: 'icon', name: 'shield-lock', tone: 'green' }}
      showChevron
      accessibilityRole="button"
      onPress={() => {
        navigation.navigate('AppLock');
      }}
      testID="settings.app-lock"
    />
  );
}
