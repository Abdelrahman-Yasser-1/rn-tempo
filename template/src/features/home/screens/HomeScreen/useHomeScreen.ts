import { useNavigation } from '@react-navigation/native'; // @tempo-feature:samples
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'; // @tempo-feature:samples
import { useTranslation } from 'react-i18next';

import { useCurrentUser, useMeQuery } from '@features/auth';
import { useNotificationsAction } from '@features/notifications'; // @tempo-feature:notification-center
import type { HomeStackParamList } from '@navigation/types'; // @tempo-feature:samples
import type { HeaderAction } from '@shared/components';
import { useRefreshOnFocus } from '@shared/hooks';

/** Logic of the home screen: greeting from the freshest user, refresh on focus and navigation. */
export function useHomeScreen() {
  // @tempo-feature:samples:start
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'Home'>>();
  // @tempo-feature:samples:end
  const { t } = useTranslation('home');
  const { data, refetch } = useMeQuery();
  const user = useCurrentUser();
  useRefreshOnFocus(refetch);

  const headerActions: HeaderAction[] = [];
  headerActions.push(useNotificationsAction()); // @tempo-feature:notification-center

  const firstName = data?.firstName ?? user?.firstName;
  const gender = data?.gender ?? user?.gender;
  // Arabic addresses a man and a woman differently; any other value uses the base `greeting` key.
  const context = gender === 'male' || gender === 'female' ? gender : undefined;
  const greeting =
    firstName === undefined ? t('greetingFallback') : t('greeting', { name: firstName, context });
  // @tempo-feature:samples:start

  const onBrowseItems = () => {
    navigation.navigate('ItemsList');
  };
  // @tempo-feature:samples:end

  return {
    greeting,
    headerActions,
    // @tempo-feature:samples:start
    onBrowseItems,
    // @tempo-feature:samples:end
  };
}
