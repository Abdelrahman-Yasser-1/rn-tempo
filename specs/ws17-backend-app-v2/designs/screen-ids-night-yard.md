# Night Yard screen IDs and coverage

The ID set every task from phase D onward accepts against. Night Yard ships 15 rendered states, not a screen inventory, so this file names the 15 that exist and defines the ones the app needs but the design does not draw yet.

- Generated: 2026-12-11. Updated 2026-12-12: 51 of the 53 drawn in `designs/6-night-yard-screens.html`.
- Source: designs/5-night-yard.html read 2026-12-11; IDs follow the Signal letter scheme
- 68 IDs: 66 drawn (15 in `5-night-yard.html`, 51 in `6-night-yard-screens.html`), 2 to design (I2, I3, while phase I is deferred). 64 task rows in the coverage table.
- How to read it: **drawn** means the state is in `designs/5-night-yard.html` or `designs/6-night-yard-screens.html` and the task matches it there. **To design** means the ID is defined here and needs a Night Yard pass before that task can close.

## Part 1: the 15 states Night Yard draws (15)

| ID | Screen | What it must contain |
| --- | --- | --- |
| A1 | Home | One card per local backend: port, routes, mocks, health, traffic and the tunnel |
| E1 | Mocks | Rules bound to a route, matched by method and path, hit count and its own switch |
| D1 | Content | CMS adapters side by side, fields edited in place, Arabic shown RTL in an LTR shell |
| G1 | Agents | MCP connections with scopes, a review queue for writes, an audit trail of denials |
| I1 | Share | One public link per backend: read-only, mocks included, revocable, with a stranger preview |
| R1 | Request | Section list, editor, response. The layout the rest of the app hangs off |
| R2 | URL, method, variables | The URL as parsed tokens, one autocomplete for variables and routes, create in place |
| R3 | Body, JSON | Focus-mode JSON editor: schema completion, inline error with a fix, validation strip |
| R4 | Body, form | Typed rows for form and multipart, the exact encoded preview, conversion between modes |
| R5 | Headers | Inherited vs override, duplicates named with the fix, bulk edit over the same rows |
| R6 | Authorization | OAuth2 with PKCE, a token card that shows when it dies, secrets kept out of the collection |
| R7 | Body, GraphQL | Operation, variables and schema docs in one view, completion driven by the schema |
| R8 | Response | Tree, tests, diff against the previous run, timing phases, save as fixture |
| R9 | Environments | Variables per scope, secrets, and every import entry point in one place |
| X1 | States and keyboard | Sending, empty, 500, backend down, and the full key map |

## Part 2: the 53 screens to design

All of Part 2 except I2 and I3 is drawn in `designs/6-night-yard-screens.html` (2026-12-12), in dark and light and in the three window chromes. I2 and I3 stay to design while phase I is deferred.

### App shell and Home (8)

| ID | Screen | What it must contain |
| --- | --- | --- |
| A2 | Backend switcher | The list behind Home: state shape, port, last used, right-click actions |
| A3 | First run | Five steps: welcome, framework, HTTPS, connect, next steps |
| A4 | Home, nothing yet | Empty state with one action: create a project or open a folder |
| A5 | Command palette | Actions, routes, records and guide pages in one ranked list |
| A6 | Guide panel | The page for the current screen, searchable, offline |
| A7 | Shortcuts sheet | Every command with its keys, per platform |
| A8 | What is new | After an update, and the one suggestion on Home |
| A9 | Open a project | Folder picker, recent projects, and attaching to an engine already running |

### Mocks (7)

| ID | Screen | What it must contain |
| --- | --- | --- |
| E2 | Mock detail | Request tab: path params, query, headers with Required, example body |
| E3 | Responses | Scenario chips with status and delay, when-conditions, reorder, presets |
| E4 | Try it | Editable request beside the response, act as an app user, matched-by shown |
| E5 | Checks | OpenAPI request validation, strict 400, spec violations listed |
| E6 | Add and import | Endpoint kinds, OpenAPI import with preview, paste cURL |
| E7 | Other kinds | GraphQL, WebSocket, SSE and a captured endpoint |
| E8 | Mocks, empty | Nothing mocked yet, with the import action first |

### Request and response (4)

| ID | Screen | What it must contain |
| --- | --- | --- |
| R10 | Collections | Folders and requests as files, drag to reorder, run a folder |
| R11 | History | Recent sends, capped, with filters and restore into the editor |
| R12 | Code sheet | cURL, fetch, axios, Python, Swift, Kotlin, Dart for the current request |
| R13 | Run report | Collection run: pass and fail per request, timings, export JSON or JUnit |

### Data and content (7)

| ID | Screen | What it must contain |
| --- | --- | --- |
| D2 | Tables | The grid, inline edit, multi-select, import and export |
| D3 | Record editor | Every field type beside the table |
| D4 | Fields | Types, and who can read or write each field |
| D5 | Users and tokens | App users, issue a token, who is signed in now |
| D6 | Media | Uploads with the records that use them |
| D7 | Content types | Fields and locales per type |
| D8 | Snapshots | Named snapshots, restore, reset to seed |

### Traffic and interception (6)

| ID | Screen | What it must contain |
| --- | --- | --- |
| T1 | Traffic | Live list with source and status filters, and the last-hour line |
| T2 | Request detail | Headers and body, replay, save as scenario, open in Request |
| T3 | Server log | Time, level and message, raw log one click away |
| T4 | Send to app | Push, webhook and realtime emits from one panel |
| T5 | Upstream | Proxy target, headers to add, path rewrite, and what happens to unknown paths |
| T6 | Interception | Per-endpoint mode, and mock or passthrough labelled on every row |

### Connect, devices and share (6)

| ID | Screen | What it must contain |
| --- | --- | --- |
| C1 | Connect sheet | Your app, devices, share and agents as four tabs |
| C2 | Devices | Simulators, emulators, phones on the LAN and browsers, with state |
| C3 | Device detail | CA state, install action, the manual step left, open a URL, screenshot |
| C4 | Snippets and QR | A copyable snippet per framework, and a QR for a real device |
| I2 | Share dialog | Visibility, expiry, read-only, the URL, QR, copy |
| I3 | Active shares | On the backend card and in Connect, with revoke |

### Agents (2)

| ID | Screen | What it must contain |
| --- | --- | --- |
| G2 | MCP setup | Transports, token, profile, snippets for Claude Code, Codex and Cursor |
| G3 | Agent activity | Tool calls in Traffic, with undo that restores the batch snapshot |

### Settings (8)

| ID | Screen | What it must contain |
| --- | --- | --- |
| S1 | Settings | One page, a section list, and a save bar that appears only when changed |
| S2 | Server and HTTPS | Port, CORS, certificates, and the trust state |
| S3 | Simulate | Network presets, faults, session mode, and the notice shown everywhere while on |
| S4 | Sign-in and OAuth | The OAuth mock, tokens, and who can issue them |
| S5 | Push and webhooks | Keys, targets, retries, and the capture inbox |
| S6 | Automated tests | Expect requests, and the CI session keys |
| S7 | Team | Members, roles, two-step reset, API keys, audit log |
| S8 | Backup | Export, import, remove the backend |

### States (5)

| ID | Screen | What it must contain |
| --- | --- | --- |
| X2 | Empty states | One per place, each with the single action that fills it |
| X3 | Errors | Engine down, port taken, CA missing, share revoked |
| X4 | Loading | Skeletons for lists, never a spinner over the whole window |
| X5 | Platform chromes | The same window on macOS, Windows and Linux |
| X6 | Tours | Three to five steps over a screen, Esc exits, keyboard first |

## Part 3: coverage, what each task accepts against

| Task | Name | Accepts against |
| --- | --- | --- |
| C12 | Night Yard tokens | All, no screen of its own |
| C13 | Cross-platform window | X5 |
| C14 | Night Yard shell | A1, A2, X5 |
| C15 | Remove Signal leftovers | A1 |
| C16 | Commands and menus per platform | A5, A7 |
| C17 | ~~Remove the web dashboard~~ **Superseded by spec.md (web dashboard kept; `npx mockyard web`).** The CLI ships `web` and the design check uses it. | ~~A1, and no browser route at all~~ A1; the web dashboard stays at `npx mockyard web` |
| C18 | This file | All |
| D0a | One type contract | None, engine only |
| D0b | Project file and data location | A9 |
| D0 | Request-matched scenarios | E3, T2 |
| D1 | Mocks and endpoints | E1 to E8 |
| D2 | Data and content | D1 to D7 |
| D3 | Traffic | T1, T2, T3, T4 |
| D4 | Settings | S1 to S8 |
| D5 | Coverage and cleanup | All |
| E1 | Request model and storage | R10, R11 |
| E2 | Builder | R2, R3, R4, R5, R6, R7 |
| E3 | Response | R8 |
| E4 | cURL and code generation | R12 |
| E5 | Scripts and tests | R8 |
| E6 | Collection runner | R13 |
| E7 | Realtime clients | R8, R12 |
| F1 | Device discovery | C2 |
| F2 | CA trust per device | C3 |
| F3 | Connect your app | C1, C4 |
| F4 | QR and templates | C4, A9 |
| F5 | Open and capture | C2, C3 |
| F6 | Attach to a running engine | A9, C2 |
| F7 | App and engine token | C2 |
| F8 | Devices on Windows and Linux | C2, C3 |
| G1 | MCP server | G2 |
| G2 | MCP tool set | G1 |
| G3 | Agent permissions | G2 |
| G4 | AI and MCP page | G1, G3 |
| G5 | MCP contract tests | None, engine only |
| H1 | Snapshots | D8 |
| H2 | Proxy mode | T5 |
| H3 | Expect requests | S6, T2 |
| H4 | OpenAPI validation and types | E5, T2 |
| H5 | Import and export | E6, R9 |
| H6 | Stateful scenarios | E3 |
| H7 | Per-endpoint mode | E2, T6 |
| H8 | Upstream settings | T5 |
| H9 | Passthrough and Record | T6, T2 |
| I1 to I4 | Share links, deferred | I1, I2, I3 |
| J1 | Guide kit | A5, A6 |
| J2 | First run | A3, X6 |
| J3 | Sample project | A3, A9 |
| J4 | Get started checklist | A1 |
| J5 | Tours | X6 |
| J6 | Discovery without nagging | A8 |
| J7 | Guide content | A6 |
| J8 | Docs site | None, external |
| J9 | Usability test | All |
| K0 | Final name | None |
| K0b | Migrate old data | A9 |
| K1 | Auto-update | A8 |
| K2 | Unsigned builds | X5 |
| K2b | CI per OS | None |
| K3 | Performance and access | X1 to X4 |
| K4 | Release notes | A8 |
| K5 | Download page | None, external |
| K6 | Launch material | None |
| L1 to L4 | Repository and package | None |

## Part 4: the three decisions this set forced

Decided on the owner go-ahead of 2026-12-11 ("كمل أي حاجة ناقصة"), after he had already set Night Yard as the design of record and deferred phase I. Each one is reversible; say so and it goes back.

### 1. Which five places win: Signal (Endpoints, Requests, Data, Traffic, Settings) or Night Yard (Home, Mocks, Content, Agents, Share)?

**Decided:** Night Yard wins because it is the design of record. Data becomes Content. Traffic and Settings stay, reached as drill-downs from the backend card on Home.

*Recorded:* agent, on the owner go-ahead of 2026-12-11 ("كمل أي حاجة ناقصة"). Reversible. Changes: The spec information-architecture section and the acceptance references for D1 to D4.

### 2. Share is drawn in Night Yard and phase I is deferred. Hide it or ship it?

**Decided:** Hidden. No Share place and no tunnel row on the Home card until the owner un-defers phase I. I1 to I3 keep their IDs for that day.

*Recorded:* agent, on the owner go-ahead of 2026-12-11. Reversible. Changes: Nothing in the design files; the Share states in designs/5-night-yard.html stay as reference.

### 3. Traffic and Settings have no Night Yard drawing. Design first, or build from the written spec?

**Decided:** Design pass first, before D3 and D4. No screen work in either phase until the screens exist.

*Recorded:* agent, on the owner go-ahead of 2026-12-11. Reversible. Changes: D3 and D4 start dates; they now wait on designs for T1 to T6 and S1 to S8.

## Notes

- The IDs follow the Signal letter scheme (A shell and Home, E mocks, R request and response, D data and content, T traffic, C connect and devices, I share, G agents, S settings, X states) so the spec task text keeps its shape.
- Nothing here is in the repository yet. It lands as `specs/ws17-backend-app-v2/designs/screen-ids-night-yard.md` and `.json` with the amendment 64 push.
- I1 to I3 are defined but phase I is deferred. They are reference only until the owner un-defers it.
