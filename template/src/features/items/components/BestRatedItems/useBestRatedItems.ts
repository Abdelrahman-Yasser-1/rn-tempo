import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useBestRatedItemsQuery } from '@features/items/api/queries';
import type { HomeStackParamList } from '@navigation/types';
import { getQueryError } from '@services/http/queryError';
import { useLanguage } from '@services/i18n/useLanguage';
import { useFocusNotifyOnChangeProps } from '@shared/hooks';

/** The best rated items, and the way to one of them. */
export function useBestRatedItems() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { language } = useLanguage();
  // Home stays mounted under the other screens of its stack.
  const notifyOnChangeProps = useFocusNotifyOnChangeProps();
  const { data, error, fetchStatus, refetch } = useBestRatedItemsQuery({ notifyOnChangeProps });

  return {
    language,
    items: data,
    error: getQueryError({ data, error, fetchStatus }),
    isEmpty: data?.length === 0,
    onRetry: () => {
      void refetch();
    },
    onItemPress: (itemId: number) => {
      navigation.navigate('ItemDetails', { itemId });
    },
  };
}
