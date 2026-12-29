# Items

## Purpose

The reference feature for server data: a paged list with search, categories and sorting, a detail view, and forms to create, change and delete.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `BestRatedItems`: The four best rated items with their pictures, for Home.
- `ItemCreateScreen`: Form that creates an item.
- `ItemDetailsScreen`: One item, with retry and back handling.
- `ItemEditScreen`: Form that changes an item and sends only what changed.
- `ItemsListScreen`: Debounced search over a paged list, with a category and a way to sort.
- `Item`: Type of an item.

## Screens and routes

Routes of the Home stack: `ItemsList`, `ItemDetails` and `ItemEdit` (param `itemId`), and `ItemCreate`. They exist only when the samples module is enabled.

## Data

Requests in `api/items.api.ts`: `GET /products` and `/products/search` (paged by `skip`, with `sortBy`, `order` and `category`), `GET /products/category-list`, `GET /products/:id`, `POST /products/add`, `PUT` and `DELETE /products/:id`. Hooks in `api/queries.ts` (`useItemsInfiniteQuery`, `useBestRatedItemsQuery`, `useItemCategoriesQuery`, `useItemQuery`; all accept `notifyOnChangeProps` so a covered screen does not re-render) and `api/mutations.ts` (`useCreateItemMutation`, `useUpdateItemMutation`, `useDeleteItemMutation`). Keys come from `itemKeys` in `api/keys.ts`.

## Spec

[`specs/items/spec.md`](../../../specs/items/spec.md), with its [design](../../../specs/items/design.md) and [tasks](../../../specs/items/tasks.md).
