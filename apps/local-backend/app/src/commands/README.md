# Signal commands — T17.C11

`registry.ts` defines the commands used by Search and actions (⌘K), keyboard
handling and the native macOS menu. Each command supplies its stable id, title,
menu position, action, availability predicate and disabled explanation. Dynamic
Start/Stop and Restart titles include the selected backend's name.

| Id                       | Title                      | Shortcut on macOS           |
| ------------------------ | -------------------------- | --------------------------- |
| `go:home`                | Home                       | ⌘0                          |
| `go:mocks`               | Mocks                      | ⌘1                          |
| `go:content`             | Content                    | ⌘3                          |
| `go:traffic`             | Traffic                    | ⌘4                          |
| `go:settings`            | Settings                   | ⌘5; native Backend menu: ⌘, |
| `view:toggle-sidebar`    | Show or hide sidebar       | ⌃⌘S                         |
| `backend:start-stop`     | Start {name} / Stop {name} | ⌘⇧S                         |
| `backend:restart`        | Restart {name}             | —                           |
| `backend:connect`        | Connect a device…          | —                           |
| `backend:copy-address`   | Copy address               | —                           |
| `backend:show-in-finder` | Show in Finder             | —                           |
| `backend:stop-all`       | Stop all backends          | —                           |
| `backend:new`            | New backend…               | ⌘N                          |
| `backend:open-folder`    | Open folder…               | ⌘O                          |
| `app:help`               | Help for this screen       | ⌘? (⌘⇧/); Ctrl+Shift+/ elsewhere |
| `app:shortcuts`          | Keyboard shortcuts         | ⌘/                          |
| `app:search`             | Search and actions         | ⌘K                          |
| `app:appearance:system`  | System                     | —                           |
| `app:appearance:light`   | Light                      | —                           |
| `app:appearance:dark`    | Dark                       | —                           |
| `open:{path}`            | Open {name}                | —                           |
| `docs`                   | Documentation              | —                           |
| `native.about`           | About Mockyard             | —                           |
| `native.hide`            | Hide Mockyard              | ⌘H (native)                 |
| `native.quit`            | Quit Mockyard              | ⌘Q (native)                 |
| `native.undo`            | Undo                       | ⌘Z (native)                 |
| `native.redo`            | Redo                       | ⇧⌘Z (native)                |
| `native.cut`             | Cut                        | ⌘X (native)                 |
| `native.copy`            | Copy                       | ⌘C (native)                 |
| `native.paste`           | Paste                      | ⌘V (native)                 |
| `native.selectAll`       | Select all                 | ⌘A (native)                 |
| `native.minimize`        | Minimize                   | ⌘M (native)                 |
| `native.maximize`        | Zoom                       | —                           |

⌘2 is reserved for Requests in phase E. Import and Export are absent until Endpoints exposes command actions. The Help
menu contains contextual Help, the API documentation link and Keyboard shortcuts. Documentation uses `openDocs(path, 'swagger')` on a running backend.

Home, sidebar visibility, Search, Appearance and backend destinations are always
available. Places require an open backend and `available()` access. Start/Stop
requires management permission and no pending engine operation; Restart also
requires a running backend. Connect requires an open backend, Copy address a
running backend, and Show in Finder the desktop app. Stop all stops running
backends the user can manage, including from Home. Desktop creation/opening is
always available; web creation keeps the owner rule and opening uses the existing
web dialog.

`executeCommand` rechecks availability and modal ownership. Disabled results stay
visible with their reason in the palette and native menu. Backend addresses use
the local scheme/port or the team server's public origin. Failures reach Signal
toasts. Standard Edit, Window and app operations use native Tauri roles and stay
outside the palette, preserving operating-system editing behavior.

`menu.ts` builds Mockyard, File, Edit, View, Backend, Window and Help, omitting
empty groups. Appearance is a View submenu; all non-role ids also appear in the
palette. Web mode has no in-page menu bar. `menuShortcut` records the Settings
menu alias in the registry. Once native accelerators are installed, the keyboard
handler yields only matching accelerators to the OS, leaving ⌘5 handled locally.
Help uses the current Signal route, or Connect while its sheet is open. ⌘K
keeps action ranking and appends a Guide group with page summaries; choosing a
page opens Help. Help can open above Connect and yields to other dialogs.

Ordinary shortcuts accept Command or Control; the sidebar chord explicitly uses
Control and Command. Dialogs, IME composition and key repeats yield to their owner.

`useAppearance` keeps the existing `studio.theme.v1` preference key. With nothing
saved the app opens dark, because Night Yard is dark first; System, Light and Dark
are all saved once chosen, and System follows the OS.

The Rust tray shows a disabled fleet count and every backend's state and port,
with Start/Stop on its row. Starting rows cannot be toggled. Stop all, Open
Mockyard and Quit (⌘Q) follow. The existing toggle events and three-second refresh
remain; per-backend Copy address is omitted from the tray, while the palette and
Backend menu provide it for the selected backend.

Verification covers exact ids, unique shortcuts, live permission checks, disabled
explanations, menu/palette parity, native accelerator ownership, keyboard routing,
appearance persistence, native menu mapping and tray state/count labels.
