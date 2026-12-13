# Night Yard shell

The Night Yard shell (T17.C14, A1 and A2) replaced Signal's source list: a title bar across the window, a six-place rail, the Backends list and the place. `shell/App` renders `Window`; `main` still wraps it in `WebGate`.

- `signalStore.ts`: version 2 navigation (Home, a backend's place, or a rail area), automatic or explicit sidebar visibility, expanded backend paths, eight recent backends and each backend's last place. Validated local storage uses `mockyard.signal.v2`. The first load migrates `studio.ui.v1`, distinguishing `studio://home` from a backend named `home`. Failed storage reads or writes never block navigation. C14 kept version 2: the loader renames the saved places Endpoints to Mocks, Data to Content and Requests to Mocks.
- `places.ts`: place labels (Mocks, Content, Traffic, Settings), existing-page mapping, the guide's page ids, the rail and the plain lines for Requests, Agents and Share, which are not built yet. Local modes supply the owner role; every role opens every place, and `canEditSettings` makes Settings view-only below admin (T17.D4).
- `Rail.tsx`: Home, Requests, Mocks, Content, Agents and Share. Mocks and Content open the current backend, else the last one used, else the first. Arrow keys move focus.
- `Sidebar.tsx`: the Backends list (A2), grouped into Running and Stopped, with a running count, ports and New backend. Arrow keys move between rows, Enter opens. Right-click and Shift+F10 open backend actions. Engine operations use the shared `hooks/useEngineActions`; Remove asks Window to confirm, preserving the folder.
- `Toolbar.tsx` and `BackendState.tsx`: the 52 px title bar with the breadcrumb (backend / place, the area, or Workspace), state words and shapes, configured-port fallback, engine actions and search. Control+Command+S toggles the sidebar. Below 960 px it starts hidden unless an explicit choice was saved.
- `Home.tsx`: the Workspace, one card per backend with its port, state, folder, Start or Stop, Open, Traffic and Settings, and a More actions menu; a three-step checklist derived from actual backend/recent state, and available simulators. The list omits CA trust until phase F adds detection.
- `ConnectSheet.tsx`: Your app addresses, Copy controls and the phone address QR. Local addresses reuse `lib/addresses`; team mode uses its public origin. Stopped backends have no live addresses. No tab strip or framework snippet is shown.
- `Window.tsx`: queries, navigation, notices, confirmation, create/open dialogs, profile/sign-out, and role context. Team is a section of Settings (`settings/SettingsPage`), shown on a team server to admins and the owner. The existing palette and native/web menu plumbing are reused; unsupported destinations are filtered. C11 owns the command/menu redesign.
- `SimulationNotice.tsx`: the amber simulation notice (S3, X5) above every place of a running backend that simulates anything (`settings/simulate` says what). It reads `GET /settings/network` and `/settings/faults` every five seconds, offers Open Simulate (Window asks `SettingsPage` to open that section) and, for admins, Turn off with Undo. It cannot be hidden.
- `BackendOnly.tsx`: wraps a place that reads the engine's admin API; a stopped backend gets one sentence instead.
- `coverage.ts`: where each tab of the old `shell/BackendView` and each old Settings section lives now (T17.D5; the view and most of `tabs/` are deleted, so each old file named there is a record), with its Night Yard screen ID, the features still without a home and the screens that wait for later phases. `coverage.test.tsx` opens the window and finds each home.
- `yard.css`: Night Yard tokens (C12), an opaque window with the traffic-light inset only in the macOS chrome (C13), and the Night Yard grid (C14): title bar, rail, list and place, with filled selections and Home cards. The title bar uses `data-tauri-drag-region="deep"` and carries the macOS traffic-light inset. No traffic lights are drawn by React.

## Interim page boundary

Every place now draws its own screen. Content draws its own place, `content/ContentPlace` (T17.D2): the section list, Tables, Users and tokens, Media and Content. Requests draws `requests/RequestsScreen`, Traffic draws `traffic/TrafficScreen` (T17.D3), and Mocks draws `mocks/MocksScreen` (T17.D1, E1 and E8), all inside `BackendOnly`. Settings has its own page (`settings/SettingsPage`, T17.D4), whose certificate, port and backup parts also work while the backend is stopped. Mocks shows the Routes list with hits and last status from the engine's stats, a context menu (Send, Duplicate, Copy URL, Copy as cURL, Delete with Undo) and the selected route beside it, `mocks/RouteDetail` (E2): Request, Responses, Try it and Checks in the fixed, segmented `Tabs`. Request (`mocks/RequestTab`) is rebuilt and saves a fixed response's request headers, example body and Needs sign-in through `PUT /endpoints/:id`; its Fields from link opens the collection's table in Content (Window passes `ContentPlace` an `initialTable`). Responses (`mocks/ResponsesTab`, E3) is rebuilt: Your app gets (the matching scenario or always one, through `/scenarios/:id`), the scenario chips with status and delay that ⌥↑ ⌥↓ or dragging reorder, presets from the built-ins, and the selected scenario's conditions, Then hand-over, status, delay, body and headers, or Normal (a collection's table settings with a preview, a fixed response's status, headers and body), saved as a draft through `PUT /endpoints/:id`. The old `shell/BackendView` and its tabs are gone (T17.D5). Four files of `tabs/` stay because live screens still use them: `ContentTypeDialog` (Content's type dialog), the `Thumb` of `Media` (Media and the media picker), `ExportMenu` (Mocks) and `ImportDialog` (New backend from an API file). Those pages still require a running admin API and show one plain running-required sentence while stopped. The notice explains this with its own Start action. Places use 20px 24px 32px padding, or 16px below 960px. The stopped/error notices and Change port navigation are present; editing a stopped backend and an offline port editor require the subsequent page work. No engine behavior is changed to circumvent that boundary.

C10 removes the Studio shell and its tests. The v1 storage key and parsing remain in `signalStore.ts`, covered by migration tests. The shared engine-action hook stays in `hooks/`. C11 replaces the legacy command destinations with the Signal registry; see `../commands/README.md` for commands and shortcuts. Tabs now offers underline and segmented variants without preview state.

## Verification

Run app `typecheck`, `lint`, `test`, and `build:web`; engine `test`; Rust `cargo check` and fleet tests; and `node apps/local-backend/scripts/{brand.mjs --check,check-boundary.mjs}` from the root. Shell tests cover navigation/persistence/migration, place roles, source-list keyboard/context access, toolbar state copy, Home row actions, Connect addresses and window notices/account permissions.

## Accessibility

The rail is a `nav` named Places and the list a `nav` named Backends; the current rail place uses `aria-current="page"`.
Focus order follows title bar (`header`) → rail → Backends list → page (`main`), with one `h1` per page.
A closed sidebar uses `hidden`, removing its controls from keyboard navigation and assistive technology.
State shapes have names; notices use `status`, and errors use `alert`.
Icon buttons and inputs require accessible labels; placeholders alone are insufficient.
Every interactive control uses the token `:focus-visible` ring in both themes, including portalled overlays.
Connect, the palette, Shortcuts and context menus contain focus, close on Escape and restore the opener.
Reduced motion disables transitions and animations app-wide. Muted text uses the contrast-tested tokens
without opacity fading (disabled controls remain visually disabled).

`ShortcutsSheet` (A12) reads command titles, menu groups and shortcut labels from the registry,
including menu aliases. Only the four general Lists hints are static. Open it with Command+/ on Mac
or Control+/ elsewhere, or choose Keyboard shortcuts in the palette or native Help menu.
Tests use Testing Library roles, names and keyboard interactions; no axe dependency is installed.

C15 moved the shell folder from `signal` to `yard`, renamed its stylesheet to `yard.css` (loaded once, from `main.tsx`), and removed five style rules nothing used (`.signal-sub`, `.signal-count`, `.signal-disclosure`, `.signal-side-foot`, `.signal-small`). The `signal-` class names, `signalStore.ts` and the `mockyard.signal.v2` and `studio.*` storage keys keep their names so saved state still loads.
