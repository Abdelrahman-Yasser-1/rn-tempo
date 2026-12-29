import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useCurrentUser, useMeQuery } from '@features/auth';
import type { HeroCardProps } from '@features/home/components/HeroCard';
import { useNotificationsAction } from '@features/notifications'; // @tempo-feature:notification-center
import type { HomeStackParamList, MainTabsParamList } from '@navigation/types';
import type { HeaderAction } from '@shared/components';
import { useRefreshOnFocus } from '@shared/hooks';

type Navigation = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, 'Home'>,
  BottomTabNavigationProp<MainTabsParamList>
>;

/** Logic of the home screen: greeting from the freshest user, refresh on focus and navigation. */
export function useHomeScreen() {
  const navigation = useNavigation<Navigation>();
  const { t } = useTranslation('home');
  const { data, refetch } = useMeQuery();
  const user = useCurrentUser();
  useRefreshOnFocus(refetch);

  const headerActions: HeaderAction[] = [];
  headerActions.push(useNotificationsAction()); // @tempo-feature:notification-center

  const person = data ?? user;
  const firstName = person?.firstName;
  const gender = person?.gender;
  // Arabic addresses a man and a woman differently; any other value uses the base `greeting` key.
  const context = gender === 'male' || gender === 'female' ? gender : undefined;
  const greeting =
    firstName === undefined ? t('greetingFallback') : t('greeting', { name: firstName, context });

  const profileCard: HeroCardProps = {
    title: t('profileHint'),
    action: t('openProfile'),
    onPress: () => {
      navigation.navigate('ProfileTab');
    },
    testID: 'home.open-profile',
  };
  // @tempo-feature:samples:start
  const itemsCard: HeroCardProps = {
    title: t('browseItemsHint'),
    action: t('browseItems'),
    onPress: () => {
      navigation.navigate('ItemsList');
    },
    testID: 'home.browse-items',
  };
  // @tempo-feature:samples:end

  return {
    greeting,
    fullName: person === null ? undefined : `${person.firstName} ${person.lastName}`,
    avatar: person?.image ? { uri: person.image } : undefined,
    headerActions,
    // The last one shows. Without the sample items that is the profile, so Home always has a card.
    hero: {
      ...profileCard,
      ...itemsCard, // @tempo-feature:samples
    },
  };
}
