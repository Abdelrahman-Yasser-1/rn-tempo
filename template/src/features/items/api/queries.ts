import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  type NotifyOnChangeProps,
} from '@tanstack/react-query';

import { BEST_RATED } from '@features/items/constants';
import type { ItemFilters } from '@features/items/types';

import { fetchItem, fetchItemCategories, fetchItems } from './items.api';
import { itemKeys } from './keys';

type QueryOptions = {
  /** Which result fields re-render the caller; screens pass `useFocusNotifyOnChangeProps()`. */
  notifyOnChangeProps?: NotifyOnChangeProps;
};

/** Pages of items for a search text (empty means all items), a category and a way to sort, 20 per page. */
export function useItemsInfiniteQuery(
  filters: ItemFilters,
  { notifyOnChangeProps }: QueryOptions = {},
) {
  return useInfiniteQuery({
    queryKey: itemKeys.list(filters),
    queryFn: ({ pageParam }) => fetchItems({ ...filters, skip: pageParam }),
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    notifyOnChangeProps,
    getNextPageParam: ({ skip, limit, total }) => (skip + limit < total ? skip + limit : undefined),
  });
}

/** The few items with the best rating. A change of an item loads them again, like every list. */
export function useBestRatedItemsQuery({ notifyOnChangeProps }: QueryOptions = {}) {
  return useQuery({
    queryKey: itemKeys.bestRated(),
    queryFn: () => fetchItems({ q: '', sort: 'rating', skip: 0, limit: BEST_RATED }),
    select: ({ products }) => products,
    notifyOnChangeProps,
  });
}

/** The categories that the list can show. */
export function useItemCategoriesQuery({ notifyOnChangeProps }: QueryOptions = {}) {
  return useQuery({
    queryKey: itemKeys.categories(),
    queryFn: fetchItemCategories,
    notifyOnChangeProps,
  });
}

/** One item by id. */
export function useItemQuery(id: number, { notifyOnChangeProps }: QueryOptions = {}) {
  return useQuery({
    queryKey: itemKeys.detail(id),
    queryFn: () => fetchItem(id),
    notifyOnChangeProps,
  });
}
