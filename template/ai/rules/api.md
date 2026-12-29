---
description: Typed, Zod-validated requests through @services/http, query key factories, mutations that invalidate, and the local backend in backend/.
globs: src/**/api/**,src/services/http/**,backend/**
---

# API

Every request goes through `request()` with a Zod schema; every query has a key from a key factory; every mutation invalidates what it changed.

- Only `src/services/http/**` may import `axios`. Features never call `axios` or `fetch` directly.
- A screen that stays mounted under another one in a stack passes `useFocusNotifyOnChangeProps()` (`@shared/hooks`) as the query's `notifyOnChangeProps`, so it does not re-render while out of focus (see `useItemQuery`).
- A screen that has nothing to show without its query passes `getQueryError(query)` (`@services/http/queryError`) to `ErrorState`: without a connection a request waits instead of failing. It is `null` while there is data to show: never replace content with an error because a refresh failed. `PaginatedList` does it by itself. One block of a screen shows `LoadFailed`, also when it is an extra; do not hide it.
- Mutations run with `networkMode: 'always'` (the default in `queryClient.ts`): without a connection they fail at once. Give each an `onError` or show its error in the form.
- A form or a button that sends uses `useSingleMutation` (`@services/http/useSingleMutation`) instead of `useMutation`: a double tap, or the keyboard and the button together, sends once. A mutation that must be able to run several times at once (reading notifications) stays with `useMutation`.
- An answer can come after signing out, or after another person signed in. A mutation that writes to a store or the cache takes `useAuthStore.getState().sessionVersion` in `onMutate`, and writes only if it is still the same.
- `request<T>(config, schema: z.ZodType<T>): Promise<T>` (`@services/http/request`) validates the response with Zod. A parse failure becomes an `ApiError` with code `UNKNOWN`.
- Errors are `ApiError { status?, code, message, details? }` with `code` one of `NETWORK | TIMEOUT | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | VALIDATION | SERVER | UNKNOWN`. Use `normalizeError(e)` and `getErrorMessageKey(err)` (maps to the `errors` i18n namespace) from `@services/http/errors`. Never show raw server messages. `ApiError.isOperational` (and `StorageError.isOperational`) is true for expected runtime failures (offline, timeout, 4xx, 5xx) and false for bugs such as a response that does not match its schema; log caught errors with `logError` (`@services/logger/logger`), which warns for operational errors and errors for bugs.
- Feature API layout (`src/features/<name>/api/`): `<name>.api.ts` (request functions), `schemas.ts` (Zod schemas and inferred types), `keys.ts` (key factory), `queries.ts` (`useQuery` hooks), `mutations.ts` (`useMutation` hooks).
- Derive types from schemas with `z.infer`; do not hand-write DTO types.
- 401 handling (single-flight refresh, retry once) is in the HTTP client. Do not reimplement it. A wrong value from a signed-in person is 422 with the field in `errors`, never 401; read it with `isFieldRefused(error, field)`.
- The API is dummyjson-compatible and served by the local backend in `backend/`. Endpoints: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PUT /auth/me/photo`, `POST /auth/change-password`, `POST /auth/delete-account`, `POST /users/add`, `PUT /users/:id`, `GET /products?limit=&skip=&sortBy=&order=&category=`, `GET /products/search?q=` (takes the same), `GET /products/category-list`, `GET /products/:id`, `POST /products/add`, `PUT /products/:id`, `DELETE /products/:id`, `GET /notifications?before=&limit=`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id`, `GET` and `PUT /notifications/settings`, plus `/auth/forgot-password`, `/auth/reset-password`, `/auth/otp/verify`, `/auth/otp/resend`, `/support/messages` and `/app-config`. They are defined once, in `backend/backend.json` (see below).

```ts
// ✅ keys.ts
export const itemKeys = {
  all: ['items'] as const,
  list: (params: { limit: number; skip: number }) => [...itemKeys.all, 'list', params] as const,
  detail: (itemId: number) => [...itemKeys.all, 'detail', itemId] as const,
};

// ✅ items.api.ts
export function getItem(itemId: number): Promise<Item> {
  return request({ method: 'GET', url: `/products/${itemId}` }, itemSchema);
}

// ✅ queries.ts
export function useItem(itemId: number) {
  return useQuery({ queryKey: itemKeys.detail(itemId), queryFn: () => getItem(itemId) });
}

// ✅ mutations.ts: invalidate the affected keys
export function useCreateItem() {
  const queryClient = useQueryClient();
  return useSingleMutation({
    mutationFn: createItem,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: itemKeys.all }),
  });
}
```

```ts
// ❌ raw axios / fetch, unvalidated response, inline key, no invalidation
import axios from 'axios';
const { data } = await axios.get(`/products/${itemId}`);
useQuery({ queryKey: ['item', itemId], queryFn: () => fetch(url).then((r) => r.json()) });
```

## The backend (`backend/`)

The app's API in development is Mockrain, a real HTTP server run from the `backend/` folder (`backend/backend.json`, `seed/`, `handlers/`). Run it with `yarn backend` (`http://localhost:8555`, the address in `.env.dev`), or edit the folder in the Mockrain app. See `backend/README.md`. There are no mock files, no mock mode in the app and no generated mocks.

- Development and Jest read the same folder. Tests start it in memory, in test mode (see `ai/rules/testing.md`).
- New endpoint: `yarn tempo g endpoint <feature>.<name>`. It writes the Zod schemas, the request function, the query key and the hook in `src/features/<feature>/api/`, and adds the endpoint (and a collection for `--resource`) to `backend/backend.json`. Edit the answer in the backend app or in the JSON; do not write a mock anywhere else.
- Give seeded data fixed values so tests can assert them. A data difference a test needs is fixed in `backend/`, not in the test.
- Errors: add a scenario to the endpoint in `backend/backend.json` (for example `notFound`), or override one route in one test with `server.use(...)`.
- Removing a feature does not edit `backend/backend.json`: delete the endpoints and collections the app no longer calls there.
