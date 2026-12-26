import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  ErrorState,
  Header,
  ListShimmer,
  OfflineBanner,
  Screen,
  Switch,
  Text,
} from '@shared/components';

import { styles } from './styles';
import { useNotificationSettingsScreen } from './useNotificationSettingsScreen';

export function NotificationSettingsScreen() {
  const { t } = useTranslation('notifications');
  const vm = useNotificationSettingsScreen();

  const renderContent = () => {
    if (vm.settings !== undefined) {
      return (
        <>
          <View style={styles.topic}>
            <Switch
              value={vm.settings.news}
              onValueChange={vm.onNews}
              label={t('settings.news')}
              accessibilityHint={t('settings.newsHint')}
              testID="notification-settings.news"
            />
            <Text color="textSecondary">{t('settings.newsHint')}</Text>
          </View>
          <Text color="textSecondary">{t('settings.always')}</Text>
        </>
      );
    }
    // Not a switch that is off: nobody knows yet what was chosen.
    return vm.error === null ? (
      <ListShimmer testID="notification-settings.loading" />
    ) : (
      <ErrorState error={vm.error} onRetry={vm.onRetry} testID="notification-settings.error" />
    );
  };

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={
        <Header
          title={t('settings.title')}
          onBack={vm.onBack}
          testID="notification-settings.header"
        />
      }
      testID="notification-settings-screen"
    >
      <OfflineBanner testID="notification-settings.offline-banner" />
      {renderContent()}
    </Screen>
  );
}
