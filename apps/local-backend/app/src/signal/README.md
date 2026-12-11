# Signal shell

Signal replaces the Studio window with the approved round 4 source list and unified toolbar. `shell/App` renders `Window`; `main` still wraps it in `WebGate`.

- `signalStore.ts`: version 2 navigation, automatic or explicit sidebar visibility, expanded backend paths, eight recent backends and each backend's last place. Validated local storage uses `mockyard.signal.v2`. The first load migrates `studio.ui.v1`, distinguishing `studio://home` from a backend named `home`. Failed storage reads or writes never block navigation.
- `places.ts`: place labels, existing-page mapping and role availability. Requests is hidden. Local modes supply the owner role; team Settings requires admin or owner.
- `Sidebar.tsx`: Home, backends, places and New backend. Arrow keys move focus, Right/Left expand or collapse, Enter opens. Right-click and Shift+F10 open backend actions. Engine operations use the shared `hooks/useEngineActions`; Remove asks Window to confirm, preserving the folder.
- `Toolbar.tsx` and `BackendState.tsx`: 52 px toolbar, state words and shapes, configured-port fallback, engine actions and search. Control+Command+S toggles the sidebar. Below 960 px it starts hidden unless an explicit choice was saved.
- `Home.tsx`: selected backend actions, folders, ports, a three-step checklist derived from actual backend/recent state, and available simulators. The list omits CA trust until phase F adds detection.
- `ConnectSheet.tsx`: Your app addresses, Copy controls and the phone address QR. Local addresses reuse `lib/addresses`; team mode uses its public origin. Stopped backends have no live addresses. No tab strip or framework snippet is shown.
- `Window.tsx`: queries, navigation, notices, confirmation, create/open dialogs, profile/sign-out, and role context. Team lives inside Settings. The existing palette and native/web menu plumbing are reused; unsupported destinations are filtered. C11 owns the command/menu redesign.
- `signal.css`: Night Yard tokens (C12), an opaque window with the traffic-light inset only in the macOS chrome (C13), filled sidebar selections, washed Home rows and responsive layout. The traffic-light strip and toolbar use `data-tauri-drag-region="deep"`. No traffic lights are drawn by React.

## Interim page boundary

Until phase D, the four places reuse `backendRenderers` and `BackendOnly`: Endpoints, Data, Logs and Settings. Those pages still require a running admin API and show one plain running-required sentence while stopped. The notice explains this with its own Start action. Places use 20px 24px 32px padding, or 16px below 960px. The stopped/error notices and Change port navigation are present; editing a stopped backend and an offline port editor require the subsequent page work. No engine behavior is changed to circumvent that boundary.

C10 removes the Studio shell and its tests. The v1 storage key and parsing remain in `signalStore.ts`, covered by migration tests. The shared engine-action hook stays in `hooks/`. C11 replaces the legacy command destinations with the Signal registry; see `../commands/README.md` for commands and shortcuts. Tabs now offers underline and segmented variants without preview state.

## Verification

Run app `typecheck`, `lint`, `test`, and `build:web`; engine `test`; Rust `cargo check` and fleet tests; and `node apps/local-backend/scripts/{brand.mjs --check,check-boundary.mjs}` from the root. Signal tests cover navigation/persistence/migration, place roles, source-list keyboard/context access, toolbar state copy, Home row actions, Connect addresses and window notices/account permissions.

## Accessibility

The source list is a `nav` named Backends; the current place uses `aria-current="page"`.
Focus order follows sidebar → toolbar (`header`) → page (`main`), with one `h1` per page.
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
