import { FlashList } from '@shopify/flash-list';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getQueryError } from '@services/http/queryError';
import { EmptyState } from '@shared/components/EmptyState';
import { ErrorState } from '@shared/components/ErrorState';
import { ListLoadingMore } from '@shared/components/ListLoadingMore';
import { ListShimmer } from '@shared/components/ListShimmer';
import { LoadFailed } from '@shared/components/LoadFailed';

import type { PaginatedListProps } from './types';
import { usePaginatedList } from './usePaginatedList';

/**
 * The list keeps the rows on the screen where they are when others arrive above them. Somebody this
 * close to the top wants to see the new row instead: after a refresh, or when Undo brings one back.
 */
const KEEP_POSITION = { autoscrollToTopThreshold: 20 };

/**
 * FlashList over the pages of a TanStack `useInfiniteQuery`: a shimmer for the first load, an
 * error state with retry, an empty state, a footer while the next page loads or fails, paging at
 * the end of the list and pull-to-refresh. Rows pass under the tab bar, and the last one ends above
 * it, so it belongs in a `<Screen preset="list">`.
 */
export function PaginatedList<TItem, TPage>({
  query,
  getItems,
  renderItem,
  keyExtractor,
  ListEmptyComponent,
  loadingComponent,
  testID,
}: PaginatedListProps<TItem, TPage>) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { items, isRefreshing, nextPageError, onNextPage, onEndReached, onRefresh, onRetry } =
    usePaginatedList({ query, getItems });
  const suffix = (part: string) => (testID ? `${testID}.${part}` : undefined);

  const error = getQueryError(query);
  if (error !== null) {
    return <ErrorState animated error={error} onRetry={onRetry} testID={suffix('error')} />;
  }
  if (query.isPending) {
    return loadingComponent ?? <ListShimmer testID={suffix('loading')} />;
  }

  let footer: ReactElement | null = null;
  if (query.isFetchingNextPage) {
    footer = <ListLoadingMore testID={suffix('loading-more')} />;
  } else if (nextPageError !== null) {
    footer = (
      <LoadFailed error={nextPageError} onRetry={onNextPage} testID={suffix('load-failed')} />
    );
  }

  return (
    <FlashList
      data={items}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      refreshing={isRefreshing}
      onRefresh={() => {
        void onRefresh();
      }}
      maintainVisibleContentPosition={KEEP_POSITION}
      // Above a search field, the first tap must open the row instead of only closing the keyboard.
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingBottom: insets.bottom }}
      testID={suffix('list')}
      ListEmptyComponent={
        ListEmptyComponent ?? (
          <EmptyState
            animation="empty"
            title={t('paginatedList.emptyTitle')}
            testID={suffix('empty')}
          />
        )
      }
      ListFooterComponent={footer}
    />
  );
}
