import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import type { SettingsStackParamList } from '@navigation/types';
import { Icon, ListItem } from '@shared/components';

/**
 * Settings row that opens the topics. Not called "Notifications": the push module has a switch of
 * that name for this phone, and this choice belongs to the account.
 */
export function NotificationTopicsRow() {
  const { t } = useTranslation('notifications');
  const navigation = useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'Settings'>>();

  return (
    <ListItem
      title={t('settings.title')}
      subtitle={t('settings.subtitle')}
      left={<Icon name="bell-cog" />}
      showChevron
      showDivider
      accessibilityRole="button"
      onPress={() => {
        navigation.navigate('NotificationSettings');
      }}
      testID="settings.notification-topics"
    />
  );
}
