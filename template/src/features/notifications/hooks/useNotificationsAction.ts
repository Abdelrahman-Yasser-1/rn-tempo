import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useUnreadCountQuery } from '@features/notifications/api/queries';
import type { HomeStackParamList } from '@navigation/types';
import type { HeaderAction } from '@shared/components';
import { useRefreshOnFocus } from '@shared/hooks';

import { useUnreadCount } from './useUnreadCount';

/** The bell for the header of a screen in the Home tab: the unread number, and the way to the list. */
export function useNotificationsAction(): HeaderAction {
  const { t } = useTranslation('notifications');
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { refetch } = useUnreadCountQuery();
  const unread = useUnreadCount();
  useRefreshOnFocus(refetch);

  return {
    icon: 'bell',
    accessibilityLabel: unread === 0 ? t('title') : t('bell', { count: unread }),
    count: unread,
    onPress: () => {
      navigation.navigate('Notifications');
    },
    testID: 'home.notifications',
  };
}
