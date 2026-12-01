# Dr. Unslopovich's diagnosis

Verdict: A tidy workshop where about nineteen of the controls are signs for rooms not built yet, and the one bench that works (send a request, read the answer) sits below the fold.
Stack: Mockyard (apps/local-backend/app), React 19 + Vite, Tauri 2 desktop; same UI served as the web dashboard. Commit 2237c05f, branch ws17/c-shell.
Reviewed: login, Home, project workbench (Overview, Endpoints + Try it + Edit endpoint dialog, Data, Content, Media, Users, Traffic, Inbox, Settings, Requests placeholder, footer drawers), light and dark, 1280x800 and 800x700. Running web dashboard (`mockyard web`) in Playwright/Chromium, not the Tauri window.
Score: 15/24 Admitted  Task path 2 · Truth 2 · Native fit ~3 · States ~2 · Access ~3 · Specificity 3
Performance: Not profiled. Static lead (suspected): the dashboard ships a 606 kB main JS chunk plus Monaco workers (vite chunk warning). Lazy-loading Monaco would keep it off the first paint.

Score reasons: Task path 2 (Try it response below the fold, preview tabs pile up, about 19 dead controls in the chrome). Truth 2 (one-option Environment select, "Use HTTPS" ticked while serving HTTP, "Port unavailable" for configured ports, plan jargon in placeholders). Native fit ~3 (real controls, menubar, focus rings; preview-tab behaviour off). States ~2 (good empty states, but almost every section is gated on a running engine, and the engine log is raw JSON). Access ~3 (2px focus rings, labelled fields; no screen reader or zoom pass). Specificity 3 (the address/QR panel and soft slate palette are this product's own; mono data cells and dead chrome dilute it).

## Noticeable
- tabs/Endpoints.tsx (Try it) Clicking Try fills a form below the table, but Send and the response sit below the fold at 800px tall. The core loop (pick an endpoint, send it, read the answer) needs scrolling and loses the table. -> Scroll Try it into view with the response visible. Better, show request and response side by side next to the list until Requests (phase E) lands.
- studio/projectStore.ts:81-93 `visit()` appends every newly visited section as another preview (italic) tab and never replaces the previous preview, so the strip fills fast (it reached 10 tabs in this session; some were restored state). No test covers replacement. The README says single click makes a preview tab, and VS Code and Postman users expect only one. -> On `section`, replace the existing non-permanent preview tab instead of appending; add a reducer test.
- Overview + Settings "No certificate in .data/certs ... Create one with `mockyard-engine certs <dir>`" asks a desktop user to run a CLI command, while Settings shows "Use HTTPS" ticked and the backend serves plain HTTP on 8443. -> Add a "Create certificate" button there, and mark the checkbox state as "HTTPS (falling back to HTTP: no certificate)".
- studio/Workbench.tsx:56-66 The Environment select always has exactly one option (the current value). It looks like a control and does nothing. -> Render it as plain text until environments exist. (Removal is under Ask first.)
- styles.css:41-46 A legacy global `h3 { text-transform: uppercase; letter-spacing }` puts every empty-state title in tracked caps ("ADD A DEVICE", "NO RUNNING PROJECTS", "VAULT"). The Studio design doesn't do this. -> Remove uppercase/tracking from the legacy h3 rule.
- tabs/Logs.tsx (Traffic, Engine log) The engine log prints raw pino JSON (`{"level":30,"time":1796111745009,...}`) on one line that runs past the panel. -> Columns for time, level and msg, with the raw line one click away.
- tabs/Endpoints.tsx, tabs/Data.tsx Every row shows 4 text actions (Try, Edit, Duplicate, red Delete). That's dense, and it puts Delete next to Duplicate on every row. It doesn't break your "actions on the item, never on hover" rule; it's just heavy. -> At minimum add a confirm-free Undo or keep the existing confirm, and make row click/Enter open the endpoint. (Moving actions is under Ask first.)

## Minor
- studio/Home.tsx:245 + engine/src/hub-backends.ts:175 Stopped projects show "Port unavailable" although backend.json sets :8443/:8444. The hub only reports the port while running. -> Return the configured port when stopped and show it muted.
- studio/sectionText.ts:8 Placeholders leak plan jargon: "Release area: E · Request runner." -> Say what is coming in user words, or nothing.
- Home rows repeat the name as the subtitle ("shop / shop"). -> Show the folder path or URL.
- tabs/Media.tsx empty state says "Choose Upload files" twice in two sentences. -> Keep one.
- Home "Get started 3 of 3 complete" stays after completion. -> Collapse it once complete.
- Footer status chips clip at 800px wide ("runn…"). -> Truncate labels, keep the dots and states.
- Settings has separate "Save settings" and "Save network settings" buttons on one page. -> One save bar per page.
- Data table sets every cell (titles, descriptions) in monospace. -> Mono only for ids, paths and JSON.

## Ask first
- Row actions (Endpoints, Data): show them only on the selected row, as Home and the sidebar already do, with Delete in the context menu and on the Del key. Changes where a frequent control lives.
- Unbuilt chrome: 13 of 21 sidebar sections say "soon", all 5 footer drawers (Console, Runner, Cookies, Vault, Trash) open "Coming in a later release", Share is disabled, and Environment has one option. They are in the approved Studio design and later phases fill them. As a finding about this phase, they make the app feel emptier than it is. Option: one "Coming next" sidebar row (or a View toggle) and hidden drawers until each ships.
- Engine gating (shell/BackendView.tsx:81-91): every section except Overview says "Start the backend" until the engine runs, including Endpoints and Settings, which only edit backend.json. If a stopped project's port is taken, the port field is behind Start (not verified; `hub.start(id, port)` may fall back). Letting definition editors work while stopped changes data flow, so it's your call.
- Sidebar band captions (BUILD, TEST, OBSERVE, SYSTEM) use tracked caps. That matches the approved Studio design and VS Code; they stay unless you want sentence case.

## Waived (not yet recorded in a chart; no `.unslop-anything/chart.md` exists)
- tracked-caps-label, studio/studio.css:270 (sidebar bands): matches the approved Studio design.
- placeholder-label (EndpointDialog 485/552/567/616/679, EntryEditor 37/41/48/70, RowDialog 88): false positives. Every input is wrapped in `field()` with a real label; placeholders are examples.
- oops-error, lib/errors.ts:5 and ui/bits.tsx:27: "Something went wrong." is the last-resort fallback for a non-Error, non-string rejection; real errors show their own message. Fine as is. A cause-free fallback could add "Check the Traffic log".

## Worth keeping
- Real controls throughout: buttons, listbox, tabs, menubar, all with visible 2px focus rings in both themes.
- Honest states: specific empty states ("Nothing was captured yet", "Nobody is signed in. A session starts when the app logs in."), and stats show real zeros, not invented numbers.
- Overview's address table (This Mac, Phone on Wi-Fi, Android emulator, iOS simulator) with copy buttons and a QR code is exactly this product's job and nobody else's.
- The soft slate palette holds in light and dark and reads like a dev tool, not a SaaS template.
- The scenario dropdown on each endpoint row is a fast, useful toggle.

## Not checked
- Performance not profiled.
- The Tauri window itself (native menu, window chrome, Devices discovery, cert trust flows). I reviewed the web dashboard build of the same UI.
- Screen reader pass, 200% zoom, reduced motion.
- Team section and roles, Import API file, Content type and record editors, upload flow, the Send/response half of Try it.
- Whether Start falls back to a free port when the configured one is taken.
