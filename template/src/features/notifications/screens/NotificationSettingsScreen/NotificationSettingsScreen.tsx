import { useTranslation } from 'react-i18next';

import {
  ErrorState,
  Header,
  ListGroup,
  ListGroupRow,
  ListShimmer,
  OfflineBanner,
  Screen,
  Switch,
} from '@shared/components';

import { styles } from './styles';
import { useNotificationSettingsScreen } from './useNotificationSettingsScreen';

export function NotificationSettingsScreen() {
  const { t } = useTranslation('notifications');
  const vm = useNotificationSettingsScreen();

  const renderContent = () => {
    if (vm.settings !== undefined) {
      return (
        <ListGroup note={`${t('settings.newsHint')} ${t('settings.always')}`}>
          <ListGroupRow>
            <Switch
              value={vm.settings.news}
              onValueChange={vm.onNews}
              label={t('settings.news')}
              accessibilityHint={t('settings.newsHint')}
              testID="notification-settings.news"
            />
          </ListGroupRow>
        </ListGroup>
      );
    }
    // Not a switch that is off: nobody knows yet what was chosen.
    return vm.error === null ? (
      <ListShimmer testID="notification-settings.loading" />
    ) : (
      <ErrorState
        animated
        error={vm.error}
        onRetry={vm.onRetry}
        testID="notification-settings.error"
      />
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
