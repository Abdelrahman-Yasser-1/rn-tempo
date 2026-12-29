# Items — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

Routes in `HomeStackParamList`: `ItemsList`, `ItemDetails { itemId: number }`, `ItemEdit { itemId: number }`, `ItemCreate`. `ItemsList` opens from the Home "Browse items" card; rows open `ItemDetails`; the header plus button opens `ItemCreate` (hidden when the flag is off). The button beside it opens a sheet with the ways to sort, and the categories are chips under the search field. The pencil in the `ItemDetails` header opens `ItemEdit`, and the trash can asks before it deletes. Deep link paths come from `LINK_PATHS`. This whole feature is the `samples` module and sits between `@tempo-feature:samples` markers.

The picture of `ItemDetails` starts behind the header, on the color of its category (`utils/categories.ts`, four tints of the palette). `ItemCreate` and `ItemEdit` keep their button at the bottom of the screen. There are only a few tags, so they are chips and not a sheet.

## Data/API

- `GET /products?limit=20&skip=N` for the plain list and `GET /products/search?q=&limit=20&skip=N` when the search text is not empty. Both return `{ products, total, skip, limit }` (`ItemsPageSchema`).
- `GET /products/:id` returns an `Item`; `POST /products/add` creates one.
- Both list requests also take `sortBy`, `order` and `category`. `GET /products/category-list` returns the names of the categories.
- `PUT /products/:id` takes only the fields that change and returns the whole item. `DELETE /products/:id` returns the item that is gone.
- Query keys (`itemKeys`): `all`, `lists()`, `list({ q, category, sort })`, `bestRated()`, `categories()`, `details()`, `detail(id)`.
- `useItemsInfiniteQuery({ q, category, sort })` uses `useInfiniteQuery` with `initialPageParam: 0`; the next param is `skip + limit` while it is below `total`.
- `useCreateItemMutation` invalidates `itemKeys.lists()` on success and shows a success toast.
- `useUpdateItemMutation` puts the answer in `detail(id)` and invalidates the lists. `useDeleteItemMutation` removes `detail(id)` and invalidates the lists. When the server answers 404, somebody else was first: a message says so and the lists load again.

## State

Server state only (TanStack Query). The category and the way to sort are local screen state too, so they start again each time the list opens. The search text is local screen state, debounced by 300 ms before it reaches the query key.

## Flags

`itemsCreateEnabled` (default `true`): hides the create button and turns `ItemCreate` into an unavailable state.

## i18n namespaces

`items` namespace: `list.*` (title, search placeholder, empty state, create label), `details.*` (price, rating, stock, category labels), `create.*` (form labels, submit, success toast, unavailable state), `edit.*`, `delete.*`, `sorts.*`.

## a11y

Chips say whether they are chosen, and the ways to sort are radio buttons. Rows are buttons, and their label is the title, the category and the price; headers use the header role; the search field and create button carry labels; the shimmer is hidden from screen readers by the shared components.

## Analytics

None.

## Risks

- Every signed-in person may change and delete every item, because the sample has no owners. Give items an owner on the server before you use this for real data.
- The local backend (Mockrain on `backend/`) starts with 100 items and stores new ones. Tests get a fresh copy each time.
