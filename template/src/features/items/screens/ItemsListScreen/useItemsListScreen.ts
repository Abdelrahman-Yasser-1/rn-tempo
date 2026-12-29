import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';

import { useItemCategoriesQuery, useItemsInfiniteQuery } from '@features/items/api/queries';
import { SEARCH_DEBOUNCE_MS } from '@features/items/constants';
import type { ItemSort } from '@features/items/types';
import type { HomeStackParamList } from '@navigation/types';
import { useFeatureFlag } from '@services/flags/useFeatureFlag';
import { getQueryError } from '@services/http/queryError';
import { useLanguage } from '@services/i18n/useLanguage';
import { useDebounce, useDisclosure, useFocusNotifyOnChangeProps } from '@shared/hooks';

/** Logic of the items list: debounced search, category, order, the paged query and navigation. */
export function useItemsListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'ItemsList'>>();
  const { language } = useLanguage();
  const canCreate = useFeatureFlag('itemsCreateEnabled');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>();
  const [sort, setSort] = useState<ItemSort>('default');
  const sortSheet = useDisclosure();
  const query = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);
  // The list stays mounted under the details screen; it must not re-render while out of focus.
  const notifyOnChangeProps = useFocusNotifyOnChangeProps();
  const itemsQuery = useItemsInfiniteQuery({ q: query, category, sort }, { notifyOnChangeProps });
  const { data: known = [], isFetching: isFetchingCategories } = useItemCategoriesQuery({
    notifyOnChangeProps,
  });
  // The chosen one stays when its last item is gone. Without its chip nobody could switch it off.
  const categories =
    category === undefined || known.includes(category) ? known : [...known, category];

  const { data, isPlaceholderData, isFetching } = itemsQuery;
  const hasRows = getQueryError(itemsQuery) === null;

  const onCategoryToggle = (chosen: string) => {
    setCategory(chosen === category ? undefined : chosen);
  };

  const onSortSelect = (chosen: ItemSort) => {
    setSort(chosen);
    sortSheet.close();
  };

  const onItemPress = (itemId: number) => {
    navigation.navigate('ItemDetails', { itemId });
  };

  const onCreate = () => {
    navigation.navigate('ItemCreate');
  };

  return {
    language,
    canCreate,
    search,
    category,
    categories,
    areCategoriesLoading: known.length === 0 && isFetchingCategories,
    /** The rows still belong to the last search. */
    isSearching: isPlaceholderData && isFetching,
    sort,
    isSortVisible: sortSheet.isOpen,
    itemsQuery,
    total: hasRows ? data?.pages[0]?.total : undefined,
    onSearchChange: setSearch,
    onCategoryToggle,
    onSortPress: sortSheet.open,
    onSortSelect,
    onSortClose: sortSheet.close,
    onItemPress,
    onCreate,
    onBack: navigation.goBack,
  };
}
