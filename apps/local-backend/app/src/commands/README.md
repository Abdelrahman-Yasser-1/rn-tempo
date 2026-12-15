# Commands — T17.C11, per platform T17.C16

`registry.ts` defines the commands used by Search and actions (⌘K or Ctrl+K), keyboard
handling and the native menu. Each command supplies its stable id, title,
menu position, action, availability predicate and disabled explanation. Dynamic
Start/Stop and Restart titles include the selected backend's name.

Shortcuts come from one map per platform, `SHORTCUTS` (amendment 64): ⌘ on macOS,
Ctrl on Windows and Linux. The platform is the window chrome's OS (`data-os`), or the
browser's in the web build. The only key that differs is the sidebar: macOS keeps ⌃⌘S,
which has no Ctrl form, so Windows and Linux use Ctrl+B.

| Id                       | Title                      | macOS                       | Windows and Linux          |
| ------------------------ | -------------------------- | --------------------------- | -------------------------- |
| `go:home`                | Home                       | ⌘1                          | Ctrl+1                     |
| `go:runner`              | Requests                   | ⌘2                          | Ctrl+2                     |
| `go:mocks`               | Mocks                      | ⌘3                          | Ctrl+3                     |
| `go:content`             | Content                    | ⌘4                          | Ctrl+4                     |
| `go:agents`              | Agents                     | ⌘5                          | Ctrl+5                     |
| `go:share`               | Share                      | ⌘6                          | Ctrl+6                     |
| `go:traffic`             | Traffic                    | ⌘7                          | Ctrl+7                     |
| `go:settings`            | Settings                   | ⌘8; Backend menu: ⌘,        | Ctrl+8; Backend menu: Ctrl+, |
| `view:toggle-sidebar`    | Show or hide sidebar       | ⌃⌘S                         | Ctrl+B                     |
| `backend:start-stop`     | Start {name} / Stop {name} | ⇧⌘S                         | Ctrl+Shift+S               |
| `backend:restart`        | Restart {name}             | —                           | —                          |
| `backend:connect`        | Connect a device…          | —                           | —                          |
| `backend:device-qr`      | Show device QR…            | —                           | —                          |
| `backend:share`          | Share a link…              | —                           | —                          |
| `backend:copy-address`   | Copy address               | —                           | —                          |
| `backend:show-in-finder` | Show in Finder; Show in File Explorer (Windows); Show in file manager (Linux) | — | — |
| `backend:stop-all`       | Stop all backends          | —                           | —                          |
| `backend:new`            | New backend…               | ⌘N                          | Ctrl+N                     |
| `backend:open-folder`    | Open folder…               | ⌘O                          | Ctrl+O                     |
| `app:help`               | Help for this screen       | ⌘? (⇧⌘/)                    | Ctrl+Shift+/               |
| `app:shortcuts`          | Keyboard shortcuts         | ⌘/                          | Ctrl+/                     |
| `app:search`             | Search and actions         | ⌘K                          | Ctrl+K                     |
| `app:appearance:system`  | System                     | —                           | —                          |
| `app:appearance:light`   | Light                      | —                           | —                          |
| `app:appearance:dark`    | Dark                       | —                           | —                          |
| `open:{path}`            | Open {name}                | —                           | —                          |
| `docs`                   | Documentation              | —                           | —                          |

Native roles are not in the palette; the OS gives them their keys.

| Role                | macOS                          | Windows                  | Linux                    |
| ------------------- | ------------------------------ | ------------------------ | ------------------------ |
| `native.about`      | About Mockyard, app menu       | About Mockyard, end of Help | About Mockyard, end of Help |
| `native.hide`       | Hide Mockyard (⌘H), app menu   | —                        | —                        |
| `native.quit`       | Quit Mockyard (⌘Q), app menu   | Exit, end of File        | Quit (Ctrl+Q), end of File |
| `native.undo`/`redo`| Undo, Redo (⌘Z, ⇧⌘Z)           | —                        | —                        |
| `native.cut` … `selectAll` | Cut, Copy, Paste, Select all | the same            | the same                 |
| `native.minimize`   | Minimize (⌘M)                  | Minimize                 | —                        |
| `native.maximize`   | Zoom                           | Maximize                 | —                        |

⌘1 to ⌘6 follow the rail from top to bottom (T17.M15). Import and Export are absent until Endpoints exposes command actions. The Help
menu contains contextual Help, the API documentation link and Keyboard shortcuts. Documentation uses `openDocs(path, 'swagger')` on a running backend.

Home, sidebar visibility, Search, Appearance and backend destinations are always
available. Places require an open backend and `available()` access. Start/Stop
requires management permission and no pending engine operation; Restart also
requires a running backend. Connect requires an open backend, Show device QR a running backend in the desktop app, Copy address a
running backend, and Show in Finder the desktop app. Stop all stops running
backends the user can manage, including from Home. Desktop creation/opening is
always available; web creation keeps the owner rule and opening uses the existing
web dialog.

`executeCommand` rechecks availability and modal ownership. Disabled results stay
visible with their reason in the palette and native menu. Backend addresses use
the local scheme/port or the team server's public origin. Failures reach the
shell's toasts. Standard Edit, Window and app operations use native Tauri roles and stay
outside the palette, preserving operating-system editing behavior.

`menu.ts` builds Mockyard, File, Edit, View, Backend, Window and Help, omitting
empty groups. Appearance is a View submenu; all non-role ids also appear in the
palette. Web mode has no in-page menu bar. `menuShortcut` records the Settings
menu alias in the registry. Once native accelerators are installed, the keyboard
handler yields only matching accelerators to the OS, leaving ⌘8 handled locally.
Help uses the current route, or Connect while its sheet is open. ⌘K
keeps action ranking and appends a Guide group with page summaries; choosing a
page opens Help. Help can open above Connect and yields to other dialogs.

On macOS a shortcut needs ⌘ (and ⌃ only when it asks for Control); on Windows and
Linux it needs Ctrl and not the Windows or Super key. Dialogs, IME composition and key
repeats yield to their owner.

### Menus per platform (T17.C16)

`createRegistry` builds the menu for the platform in the context, and the menu and the
palette list the same command ids on every platform (`registry.test.ts` checks all three).

- **macOS:** the menu bar has the Mockyard app menu (About, Hide, Quit), then File, Edit,
  View, Backend, Window and Help.
- **Windows:** the window's menu bar has no app menu. Exit closes File and About closes Help.
  Edit has Cut, Copy, Paste and Select all; Undo and Redo stay with the text field, because
  Tauri's Windows menus cannot hold those roles.
- **Linux:** the same as Windows, but File ends in Quit (Ctrl+Q). Linux menus have no Quit,
  Hide, Minimize or Maximize role, so `menu.rs` adds Quit as an ordinary item that exits the
  app, and the title bar keeps the window buttons.

`menu.rs` also drops any role a platform cannot show, so an old model cannot add an empty
item, and it never opens a menu with a separator.

`useAppearance` keeps the existing `studio.theme.v1` preference key. With nothing
saved the app opens dark, because Night Yard is dark first; System, Light and Dark
are all saved once chosen, and System follows the OS.

The Rust tray shows a disabled fleet count and every backend's state and port,
with Start/Stop on its row. Starting rows cannot be toggled. Stop all, Open
Mockyard and Quit follow. The tray is the same menu on all three: the macOS menu bar
extra, the Windows notification area and the Linux status area (where a click always
opens the menu). Its last item says Exit on Windows and Quit elsewhere. The existing toggle events and three-second refresh
remain; per-backend Copy address is omitted from the tray, while the palette and
Backend menu provide it for the selected backend.

Verification covers exact ids, unique shortcuts, live permission checks, disabled
explanations, menu/palette parity, native accelerator ownership, keyboard routing,
appearance persistence, native menu mapping and tray state/count labels, and, per
platform, the shortcut map, ⌘ and Ctrl labels and matching, the menu shape and the Quit item.
