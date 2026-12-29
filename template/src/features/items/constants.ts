import type { ParseKeys } from 'i18next';

import type { ItemSort } from './types';

/** Page size of the items list (contract C13). */
export const ITEMS_PAGE_SIZE = 20;

/** How many of the best rated items Home shows, two in a row. */
export const BEST_RATED = 4;

/** Delay between the last keystroke and the server search. */
export const SEARCH_DEBOUNCE_MS = 300;

// t('sorts.default', { ns: 'items', defaultValue: 'Standard order' })
// t('sorts.title', { ns: 'items', defaultValue: 'Title, A to Z' })
// t('sorts.priceLow', { ns: 'items', defaultValue: 'Price, low to high' })
// t('sorts.priceHigh', { ns: 'items', defaultValue: 'Price, high to low' })
// t('sorts.rating', { ns: 'items', defaultValue: 'Best rated' })
/** The ways to sort the list, in the order of the sheet. */
export const ITEM_SORTS = [
  { value: 'default', labelKey: 'sorts.default' },
  { value: 'title', labelKey: 'sorts.title' },
  { value: 'priceLow', labelKey: 'sorts.priceLow' },
  { value: 'priceHigh', labelKey: 'sorts.priceHigh' },
  { value: 'rating', labelKey: 'sorts.rating' },
] as const satisfies readonly { value: ItemSort; labelKey: ParseKeys<'items'> }[];

/** Static pickup slots of the create form; the picker groups them by morning, afternoon and evening. */
export const PICKUP_SLOTS = [
  { value: '09:00' },
  { value: '10:30' },
  { value: '12:00' },
  { value: '14:00' },
  { value: '15:30' },
  { value: '17:00' },
  { value: '18:30' },
] as const;
// @tempo-feature:webview:start

/**
 * Page the "Open product page" button shows in the in-app browser. dummyjson has no per-product
 * web page (`/products/<id>` is the JSON API), so the sample opens its products documentation.
 */
export const PRODUCT_PAGE_URL = 'https://dummyjson.com/docs/products';
// @tempo-feature:webview:end
// @tempo-feature:file-picker:start

/** Largest attachment of the create form, in megabytes. */
export const ATTACHMENT_MAX_MB = 5;
// @tempo-feature:file-picker:end
