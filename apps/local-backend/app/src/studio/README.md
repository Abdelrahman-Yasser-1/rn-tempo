# Studio frame — T17.C3a

The supplied C3a brief and Studio design define the approved scope. Home is a
small project launcher until C3b. Native menus and command search belong to C4.

Implementation plan and proposed cumulative commits (leave uncommitted):

1. Store and sections: pure project/tab/history reducer, validated injectable
   persistence, section IDs and availability; reducer/persistence tests.
2. Title bar: controlled project Tabs, pinned Home, project actions and Running
   popover; test assigned ports, individual stop, Stop all and failures.
3. Header: history, project selector, engine start/stop, search callback, disabled
   Share reason, notifications and remembered root theme; slot tests.
4. Sidebar: four collapsible bands, ListRows, single selection with roving focus,
   persistent menus and soon chips; keyboard/selection tests.
5. Footer and right bar: per-project drawer and context placeholders, honest
   status chips, Info metadata; test toggles and context.
6. Workbench, Studio and App: nested SplitPanes, responsive collapse, temporary
   BackendView host, project launcher and existing dialogs, web/account flows;
   integration and shortcut tests. Run app lint/typecheck/full tests, brand and
   boundary checks, and web build.

Visual direction: reuse the existing soft slate tokens, system UI typography,
compact rows, raised project tabs and underlined editor tabs. Quiet separators
express the pane structure. No new palette, dependencies or motion.

Review focus: Home cannot close or move; closing a project never stops its engine;
project state survives switching/reopening; history skips closed tabs; unavailable
pages are honest placeholders; failures in storage never prevent use; engine
ports are authoritative; team permissions and web sign-in remain intact.

BackendView has no initial-tab prop. Equivalent Studio sections host the complete
existing view without changing its internal navigation until phase D. Its child
request subscriptions remain owned by the existing pages. No duplicate shell
subscription is created. Right context bar starts closed. Under 900px side panes
start collapsed; explicit layout controls can reopen them.
