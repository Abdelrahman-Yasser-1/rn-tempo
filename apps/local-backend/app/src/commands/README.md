# Studio commands — T17.C4

Implementation sequence: registry and ranked modal palette; registry keyboard
handler and web menu; native menu model mapping, IPC and capability. Each stage
includes behavior tests. Final checks are app lint, typecheck, full tests, brand
and boundary checks. Rust is reviewed as source only in this task.

Keep the existing slate tokens, compact rows and system typography. The palette
uses a single input with an active descendant; disabled results remain readable.

Add a command in `registry.ts`, with a stable ID, title, group, `when`, disabled
reason and action. Set `menu` (and optionally `submenu`) to include it in both
menus; set `shortcut` once to include it in keyboard handling and native
accelerators. Project and section entries participate in Search; commands also
appear in the commands-only palette. `executeCommand` always rechecks context.

Desktop native menus own every accelerator present in the menu model. The web
handler consumes those keys without running them, preventing local tab handlers
from also acting. Web mode runs registry shortcuts directly. Native standard
editing/app/window items use predefined Tauri roles, outside the palette; they
remain native so text fields retain OS editing behavior. Other shortcuts and
commands yield while a dialog owns focus. Native model sync disables application
commands while a modal is open. Failures are reported through Studio toasts.

Docs uses the existing backend `openDocs(path, 'swagger')` API, so it requires a
running project. Request-runner and other later-phase mutations are disabled.
