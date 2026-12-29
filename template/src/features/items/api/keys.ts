import type { ItemFilters } from '@features/items/types';

export const itemKeys = {
  all: ['items'] as const,
  lists: () => [...itemKeys.all, 'list'] as const,
  list: (filters: ItemFilters) => [...itemKeys.lists(), filters] as const,
  bestRated: () => [...itemKeys.lists(), 'best-rated'] as const,
  categories: () => [...itemKeys.all, 'categories'] as const,
  details: () => [...itemKeys.all, 'detail'] as const,
  detail: (id: number) => [...itemKeys.details(), id] as const,
};
