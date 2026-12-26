import { z } from 'zod';

import { ITEMS_PAGE_SIZE } from '@features/items/constants';
import {
  CreatedItemSchema,
  ItemSchema,
  ItemsPageSchema,
  type CreateItem,
  type EditItem,
  type ItemFilters,
  type ItemSort,
} from '@features/items/types';
import { request } from '@services/http/request';

type FetchItemsParams = ItemFilters & Readonly<{ skip: number; limit?: number }>;

const SORT_PARAMS: Record<ItemSort, Readonly<{ sortBy: string; order: 'asc' | 'desc' }> | null> = {
  default: null,
  title: { sortBy: 'title', order: 'asc' },
  priceLow: { sortBy: 'price', order: 'asc' },
  priceHigh: { sortBy: 'price', order: 'desc' },
  rating: { sortBy: 'rating', order: 'desc' },
};

/** One page of items; a non-empty `q` switches to the server-side title search. */
export function fetchItems({
  q,
  category,
  sort = 'default',
  skip,
  limit = ITEMS_PAGE_SIZE,
}: FetchItemsParams) {
  const query = q.trim();
  return request(
    {
      method: 'GET',
      url: query === '' ? '/products' : '/products/search',
      params: {
        ...(query === '' ? {} : { q: query }),
        ...(category === undefined ? {} : { category }),
        ...SORT_PARAMS[sort],
        limit,
        skip,
      },
    },
    ItemsPageSchema,
  );
}

/** The categories that have an item. */
export function fetchItemCategories() {
  return request({ method: 'GET', url: '/products/category-list' }, z.array(z.string()));
}

export function fetchItem(id: number) {
  return request({ method: 'GET', url: `/products/${String(id)}` }, ItemSchema);
}

export function createItem(body: Readonly<CreateItem>) {
  return request({ method: 'POST', url: '/products/add', data: body }, CreatedItemSchema);
}

/** Changes the fields that are sent. The answer is the whole item. */
export function updateItem({ id, changes }: Readonly<{ id: number; changes: Partial<EditItem> }>) {
  return request({ method: 'PUT', url: `/products/${String(id)}`, data: changes }, ItemSchema);
}

/** The answer is the item that is gone. */
export function deleteItem(id: number) {
  return request({ method: 'DELETE', url: `/products/${String(id)}` }, ItemSchema);
}
