import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { NotificationRow } from '@features/notifications/components/NotificationRow';
import type { Notification } from '@features/notifications/types';
import {
  Button,
  EmptyState,
  Header,
  ListShimmer,
  OfflineBanner,
  PaginatedList,
  Screen,
  Text,
} from '@shared/components';

import { styles } from './styles';
import { useNotificationsScreen } from './useNotificationsScreen';

const getKey = (notification: Notification) => String(notification.id);

export function NotificationsScreen() {
  const { t } = useTranslation('notifications');
  const vm = useNotificationsScreen();
  const { language, loadedAt, onRowPress, onRemove } = vm;

  const renderItem = useCallback(
    ({ item }: Readonly<{ item: Notification }>) => (
      <NotificationRow
        notification={item}
        language={language}
        loadedAt={loadedAt}
        onPress={onRowPress}
        onRemove={onRemove}
      />
    ),
    [language, loadedAt, onRowPress, onRemove],
  );

  return (
    <Screen preset="list" testID="notifications-screen">
      <Header title={t('title')} onBack={vm.onBack} testID="notifications.header" />
      <OfflineBanner testID="notifications.offline-banner" />
      {vm.hasRows && (
        <View style={styles.bar}>
          <Text color="textSecondary" accessibilityLiveRegion="polite" testID="notifications.count">
            {vm.unread === 0 ? t('list.allRead') : t('list.unread', { count: vm.unread })}
          </Text>
          <Button
            title={t('list.readAll')}
            variant="ghost"
            size="sm"
            disabled={vm.unread === 0}
            onPress={vm.onReadAll}
            testID="notifications.read-all"
          />
        </View>
      )}
      <View style={styles.body}>
        <PaginatedList
          query={vm.listQuery}
          getItems={vm.getItems}
          renderItem={renderItem}
          keyExtractor={getKey}
          ListEmptyComponent={
            vm.isLoadingMore ? (
              <ListShimmer />
            ) : (
              <EmptyState
                animation="empty"
                title={t('list.emptyTitle')}
                message={t('list.emptyMessage')}
                testID="notifications.empty"
              />
            )
          }
          testID="notifications"
        />
      </View>
    </Screen>
  );
}
