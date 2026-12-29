import { useNavigation, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useItemQuery } from '@features/items/api/queries';
import type { HomeStackParamList } from '@navigation/types';
import { getQueryError } from '@services/http/queryError';

/** Logic of the edit screen: the item of the route, retry and back navigation. */
export function useItemEditScreen(route: RouteProp<HomeStackParamList, 'ItemEdit'>) {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'ItemEdit'>>();
  const { data, error, fetchStatus, refetch } = useItemQuery(route.params.itemId);

  return {
    item: data,
    error: getQueryError({ data, error, fetchStatus }),
    onRetry: () => {
      void refetch();
    },
    onBack: navigation.goBack,
  };
}
