# T17.C9 — Signal shell

Implemented on `ws17/c-shell` after pulling (already up to date).

## Commits

1. `9ba31294` — `feat(local-backend): add the Signal navigation store`
2. `013a850c` — `feat(local-backend): report the configured port of stopped backends`
3. `1ff241d9` — `feat(local-backend): add the Signal sidebar and toolbar`
4. `1c5bc6f6` — `feat(local-backend): add the Signal Home and Connect sheet`
5. This report's commit — `feat(local-backend): switch the app to the Signal shell`

Each commit carries the requested Codex co-author trailer and is pushed with plain `git push`.

## Screen review

Browser fixtures used synthetic data; no actual backend folders were changed. Captures for A7, A10, X1, X2 and X3 at both 1280×900 and 800×900, light and dark, are in the delegated agent report directory's `evidence/` folder.

| Screen | What to inspect |
| --- | --- |
| A7 | Your backends, folder metadata, configured ports, state words/shapes, selected-row actions, state-derived Get started and Devices. No discovery/update placeholders. |
| A8 | Empty backend list explains the folder, with New backend and Open folder. Sample-project onboarding remains phase J. |
| A10 | Right-click or Shift+F10 on a sidebar backend: Open, Start/Stop, Restart, Connect, Copy address, desktop-only Finder, Remove and Stop all. No Share entry. |
| E1 chrome | 232 px source list, 52 px toolbar, filled place selection, place title, state/port subtitle, Start/Stop, Connect and Search. Existing Endpoints page remains until phase D. |
| X1 | Stopped notice with Start backend; subtitle uses configured port. |
| X2 | Engine error notice with Change port navigation to Settings; error shape and subtitle. |
| X3 | Starting notice, triangle, configured port and disabled Start. |
| C1 | Connect opens Your app directly: client addresses, Copy and phone QR, without tabs or framework snippet. |

The sidebar starts hidden below 960 px and an explicit toggle persists. Command+Control+S works. Team Settings/Team and lifecycle actions retain role checks; account/profile and sign-out remain available, and WebGate is unchanged.

## Validation

- App: `corepack yarn typecheck`, `corepack yarn lint`, `corepack yarn test` — **63 files, 556 tests passed**, including **25 Signal tests**. Studio tests remain passing.
- Engine: `corepack yarn test` — **63 files, 806 tests passed**. Its embedded Jest fixture runs each pass 14 tests in 5 suites.
- Rust: `cargo check` passed; `cargo test fleet::tests` — **4 passed**, including configured-port serialization.
- Root checks: `node apps/local-backend/scripts/brand.mjs --check` and `node apps/local-backend/scripts/check-boundary.mjs` passed. Root `lint` invokes these scripts; there are no root `brand:check`/`boundary:check` aliases.
- App: `corepack yarn build:web` passed. Vite reports the existing large-chunk advisory for Monaco/application bundles.
- Browser: captured the screen/size/tone matrix using cmux; no browser errors during the flow checks. Native Tauri window rendering was not launched; Rust was compiled and tested.

## Changes and limits relative to the brief

- The existing `backendRenderers`/`BackendOnly` pages require a running admin API. As explicitly requested, these are reused unchanged in behavior until phase D. The specified stopped notice and Change port navigation are implemented, but stopped endpoint editing and an offline port editor are not provided by these legacy pages. This is an existing limitation, not a change to engine/API behavior.
- Simulator discovery does not return CA trust, so Home says “CA state unavailable” rather than inferring trust from the backend certificate. New device discovery/trust functionality remains phase F.
- A8's sample-project action is omitted because sample onboarding belongs to phase J and unbuilt actions must stay hidden.
- `useEngineActions` moved to `hooks/` with a Studio compatibility re-export. The shared BackendOnly hint now points to the toolbar instead of the removed Overview destination.
- Studio tests that previously rendered App now render Studio explicitly. App/web tests exercise Signal. The existing command registry remains in place for C11; the Window adapter filters unsupported commands and destinations rather than exposing placeholders.
- No dependencies or frozen identifiers were changed. Only the T17.C9 checkbox was ticked.
