# Home — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

`Home` is the root of the Home tab stack (`HomeStackParamList`). At the top are the photo, the greeting and the bell. They scroll away with the page. Below is one large dark card with one button: Browse items navigates to `ItemsList` (samples module only), and without that module the button opens the profile. Then come the news (cms module) and `BestRatedItems` of the items feature (samples module). Deep link path from `LINK_PATHS.Home`.

## Data/API

Reuses `useMeQuery()` from `@features/auth` (`GET /auth/me`, key `authKeys.me()`). No new endpoints. The best rated items load inside `BestRatedItems`.

## State

Server state only. The name falls back to the auth store user, then to a generic greeting.

## Flags

None.

## i18n namespaces

`home` namespace: `greeting` (`{{name}}`), `greetingFallback`, `browseItems`, `browseItemsHint`, `openProfile`, `profileHint`.

## a11y

The greeting and the text of the card use the header role; the photo is hidden, because the greeting says the name; the offline banner is announced.

## Analytics

None.

## Risks

- Refetch on focus can flicker the greeting; the cached value is shown while refetching.
