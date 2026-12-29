import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ItemRow } from '@features/items/components/ItemRow';
import { SortSheet } from '@features/items/components/SortSheet';
import { ITEM_SORTS } from '@features/items/constants';
import type { Item, ItemsPage } from '@features/items/types';
import { categoryLabel } from '@features/items/utils/categories';
import {
  Bone,
  EmptyState,
  FilterBar,
  Header,
  Icon,
  Loader,
  PaginatedList,
  Screen,
  Skeleton,
  Text,
  TextField,
} from '@shared/components';
import type { HeaderAction } from '@shared/components';

import { styles } from './styles';
import { useItemsListScreen } from './useItemsListScreen';

const getItems = (page: ItemsPage) => page.products;
/** Widths of the chips that are still to come. */
const WAITING_CHIPS = [88, 104, 112, 96];

const getItemKey = (item: Item) => String(item.id);

export function ItemsListScreen() {
  const { t } = useTranslation('items');
  const vm = useItemsListScreen();

  const renderItem = ({ item, index }: Readonly<{ item: Item; index: number }>) => (
    <ItemRow
      item={item}
      language={vm.language}
      onPress={vm.onItemPress}
      testID={`items-list.item-${String(index)}`}
    />
  );

  const sorting = ITEM_SORTS.find(({ value }) => value === vm.sort) ?? ITEM_SORTS[0];
  const sortAction: HeaderAction = {
    icon: 'arrows-sort',
    accessibilityLabel: t('list.sort', { sort: t(sorting.labelKey) }),
    onPress: vm.onSortPress,
    testID: 'items-list.sort-button',
  };
  const createAction: HeaderAction = {
    icon: 'plus',
    accessibilityLabel: t('list.create'),
    onPress: vm.onCreate,
    testID: 'items-list.create-button',
  };

  return (
    <Screen preset="list" testID="items-list-screen">
      <Header
        title={t('list.title')}
        onBack={vm.onBack}
        actions={vm.canCreate ? [sortAction, createAction] : [sortAction]}
        testID="items-list.header"
      />
      <View style={styles.search} testID="items-list.search">
        <TextField
          value={vm.search}
          onChangeText={vm.onSearchChange}
          placeholder={t('list.searchPlaceholder')}
          accessibilityLabel={t('list.searchLabel')}
          left={
            vm.isSearching ? <Loader size="sm" /> : <Icon name="search" color="textSecondary" />
          }
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          testID="items-list.search-input"
        />
      </View>
      {vm.areCategoriesLoading && (
        <View style={styles.categories}>
          <Skeleton testID="items-list.categories-loading">
            <View style={styles.waiting}>
              {WAITING_CHIPS.map((width) => (
                <Bone key={width} width={width} height="100%" radius="full" />
              ))}
            </View>
          </Skeleton>
        </View>
      )}
      {vm.categories.length > 0 && (
        <View style={styles.categories} testID="items-list.categories-row">
          <FilterBar
            filters={vm.categories.map((category) => ({
              key: category,
              label: categoryLabel(category, vm.language),
            }))}
            selected={vm.category === undefined ? [] : [vm.category]}
            onToggle={vm.onCategoryToggle}
            testID="items-list.categories"
          />
        </View>
      )}
      {vm.total === undefined ? null : (
        <Text
          variant="bodySmall"
          color="textSecondary"
          style={styles.count}
          testID="items-list.count"
        >
          {t('list.count', { count: vm.total })}
        </Text>
      )}
      <View style={styles.body} testID="items-list.body">
        <PaginatedList
          // Another category or order starts at the top again.
          key={`${vm.category ?? ''}-${vm.sort}`}
          query={vm.itemsQuery}
          getItems={getItems}
          renderItem={renderItem}
          keyExtractor={getItemKey}
          ListEmptyComponent={
            <EmptyState
              animation="search"
              title={t('list.emptyTitle')}
              message={t('list.emptyMessage')}
              testID="items-list.empty"
            />
          }
          testID="items-list"
        />
      </View>
      <SortSheet
        visible={vm.isSortVisible}
        value={vm.sort}
        onSelect={vm.onSortSelect}
        onClose={vm.onSortClose}
      />
    </Screen>
  );
}
