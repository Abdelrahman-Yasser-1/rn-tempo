import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useBestRatedItemsQuery } from '@features/items/api/queries';
import type { HomeStackParamList } from '@navigation/types';
import { useLanguage } from '@services/i18n/useLanguage';
import { useFocusNotifyOnChangeProps } from '@shared/hooks';

/** The best rated items, and the way to one of them. */
export function useBestRatedItems() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { language } = useLanguage();
  // Home stays mounted under the other screens of its stack.
  const notifyOnChangeProps = useFocusNotifyOnChangeProps();
  const { data, isError } = useBestRatedItemsQuery({ notifyOnChangeProps });

  return {
    language,
    items: data,
    isGone: data === undefined ? isError : data.length === 0,
    onItemPress: (itemId: number) => {
      navigation.navigate('ItemDetails', { itemId });
    },
  };
}
