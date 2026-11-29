# Studio frame — T17.C3a / T17.C3b

The supplied C3a brief and Studio design define the approved scope. Home now hosts the real project library, simulator list, running backends,
state-derived checklist and recent projects. C4 adds native menus and command search through the shared registry.

Implementation plan and proposed cumulative commits (leave uncommitted):

1. Store and sections: pure project/tab/history reducer, validated injectable
   persistence, section IDs and availability; reducer/persistence tests.
2. Title bar: controlled project Tabs, pinned Home, project actions and Running
   popover; test assigned ports, individual stop, Stop all and failures.
3. Header: history, project selector, engine start/stop, search callback, disabled
   Share reason, notifications and remembered root theme; slot tests.
4. Sidebar: four collapsible bands, ListRows, single selection with roving focus,
   selected/focused row menus and muted soon labels; keyboard/selection tests.
5. Footer and right bar: per-project drawer and context placeholders, honest
   status chips, Info metadata; test toggles and context.
6. Workbench, Studio and App: nested SplitPanes, responsive collapse,
   SectionPage host, project launcher and existing dialogs, web/account flows;
   integration and shortcut tests. Run app lint/typecheck/full tests, brand and
   boundary checks, and web build.

Visual direction: reuse the existing soft slate tokens, system UI typography,
compact rows, raised project tabs and underlined editor tabs. Quiet separators
express the pane structure. No new palette, dependencies or motion.

Review focus: Home cannot close or move; closing a project never stops its engine;
project state survives switching/reopening; history skips closed tabs; unavailable
pages are honest placeholders; failures in storage never prevent use; engine
ports are authoritative; team permissions and web sign-in remain intact.

C3c renders exactly one section through `SectionPage`, with shared renderers and
`BackendOnly` in `shell/BackendView`. Overview hosts Dashboard; Traffic hosts Logs.
Upcoming sections use their individual release descriptions in `sectionText.ts`.
Settings and Team retain team-server role restrictions, including for restored tabs.
Overview is the first unbanded sidebar row. Single clicks create preview section
tabs; double clicks promote them. Closing returns to the previous open section.
Right context bar starts closed. Under 900px side panes start collapsed; explicit
layout controls can reopen them.

Legacy CSS variables bridge to Studio tokens, including system appearance without
`data-tone`. Monaco uses the same root tone, with OS fallback outside Studio. Header and command palette share System/Light/Dark state. Chrome uses
39/42/35/27px title/header/workbench/footer heights, 1px separators, 6px project-tab
corners, 4px controls, 27px sidebar rows, and quiet 10.5px band captions. RightBar
Info has state, all available addresses, and role-gated Start/Stop controls.

Proposed commits (changes deliberately left uncommitted):
1. Legacy token bridge and appearance selector.
2. Studio chrome fidelity and selection-based row actions.
3. Section pages, Overview, preview tabs and routing/permission regressions.

Visual verification requires the owner's screenshots: this sandbox cannot bind
localhost or capture the app. CSS and markup were compared with the agreed HTML.

C3b replaces the temporary launcher. `Home.tsx` owns selection and project actions;
Studio owns the existing create/open dialogs and tab focus. All Home copy lives in
`homeText.ts`; `home.css` uses the shared design tokens in a bounded single column.
Home and Running use the same backend query cache and engine mutation hook.

Recent paths are persisted by `projectStore`, deduplicated and capped at eight.
Closing tabs retains them; successful Remove clears their tabs, UI state and recent
entries. Existing version-1 storage without recents migrates to an empty list.
Management actions preserve existing team admin checks; web mode opens only named
server folders and never reveals local folders or discovers local simulators.

The simulator API supplies name, runtime and ID, without a state field. Home labels
state unavailable rather than guessing. Android/QR/CA flows remain phase F work.
The three Get started steps derive completion from current backend state and
opened paths. The source marks the T17.J4 extension point for grouped usage guides;
no checklist click stores completion.

## Commands and menus — T17.C4

`commands/registry.ts` is the source of application commands, search destinations,
keyboard shortcuts, enabled predicates and disabled reasons. Studio supplies
current state and existing actions; menus and palettes do not mutate Studio
state directly. Read `../commands/README.md` when adding an action.

Search (Cmd/Ctrl+K) includes projects, sections and commands; Cmd/Ctrl+Shift+P
shows commands only. The shared palette supports ranked matching, arrows,
Enter, Escape, disabled explanations and focus return. Cmd/Ctrl+/ opens the C5
shortcuts-sheet placeholder toast. Home remains pinned and closing a project
never stops its engine. Reload refreshes the dashboard query cache.

Web mode shows the registry-derived MenuBar above the project title tabs. In the
desktop app, Rust installs that same model through `set_menu` and emits
`menu://command`. The listener is registered before the first menu installation;
updates are serialized and obsolete pending updates are skipped. Native menus
own their accelerators once installation succeeds: the web handler consumes
those keys without executing them, so local tab shortcuts cannot also run. If a
later menu update fails, ownership stays native and execution still checks live
context. Initial installation failures leave web shortcuts available and show a
toast. Native predefined app, Edit and Window actions keep OS semantics.

Header and palette share one theme state. System appearance follows OS changes;
explicit light/dark choices persist. API documentation uses the existing
`openDocs(path, 'swagger')`, requiring a running project. Later-phase commands
are visible but disabled with a release explanation. The tray remains unchanged.
