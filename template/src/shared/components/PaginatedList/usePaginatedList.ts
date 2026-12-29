import { onlineManager } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError, getErrorMessageKey } from '@services/http/errors';
import { toast } from '@services/toast/toast';

import type { PaginatedListProps, PaginatedQuery } from './types';

type UsePaginatedListParams<TItem, TPage> = Pick<
  PaginatedListProps<TItem, TPage>,
  'query' | 'getItems'
>;

/** Why the next page did not come. */
function getNextPageError({
  hasNextPage,
  fetchStatus,
  isFetchNextPageError,
  error,
}: Pick<
  PaginatedQuery<unknown>,
  'hasNextPage' | 'fetchStatus' | 'isFetchNextPageError' | 'error'
>): Error | null {
  // Without a connection it waits, and nothing would say so at the end of the list.
  if (hasNextPage && fetchStatus === 'paused') {
    return new ApiError({ code: 'NETWORK', message: 'Offline' });
  }
  return isFetchNextPageError ? error : null;
}

/** Flattens the pages and wires paging and pull-to-refresh to the infinite query. */
export function usePaginatedList<TItem, TPage>({
  query,
  getItems,
}: UsePaginatedListParams<TItem, TPage>) {
  const { data, hasNextPage, isFetchingNextPage, isRefetching, isPlaceholderData } = query;
  const { error, fetchStatus, isFetchNextPageError, fetchNextPage, refetch } = query;
  const { t } = useTranslation();
  // Pass a stable `getItems` (module level or memoised) to keep the item list identity.
  const items = useMemo(
    () => data?.pages.flatMap((page) => getItems(page)) ?? [],
    [data, getItems],
  );

  const nextPageError = getNextPageError({ hasNextPage, fetchStatus, isFetchNextPageError, error });

  const onNextPage = () => {
    // Without a connection the query waits, and the row says so (`nextPageError`).
    if (fetchStatus === 'idle') {
      void fetchNextPage({ cancelRefetch: false });
    }
  };

  const onEndReached = () => {
    // The end stays reached after a failure. Asking again by itself would never stop.
    if (hasNextPage && !isFetchingNextPage && nextPageError === null) {
      onNextPage();
    }
  };

  const onRetry = () => {
    void refetch();
  };

  const onRefresh = async () => {
    if (!onlineManager.isOnline()) {
      toast.error(t('errorState.offlineTitle'), t('errorState.offlineMessage'));
      return;
    }
    // A pull supersedes paging. A later end event must not cancel the pull.
    const result = await refetch();
    if (result.isError) {
      toast.error(
        t('paginatedList.refreshFailed'),
        t(getErrorMessageKey(result.error), { ns: 'errors' }),
      );
    }
  };

  return {
    items,
    // A refetch that is neither paging nor a search switching placeholder data is a pull to refresh.
    isRefreshing:
      fetchStatus !== 'paused' && isRefetching && !isFetchingNextPage && !isPlaceholderData,
    nextPageError,
    onNextPage,
    onEndReached,
    onRefresh,
    onRetry,
  };
}
