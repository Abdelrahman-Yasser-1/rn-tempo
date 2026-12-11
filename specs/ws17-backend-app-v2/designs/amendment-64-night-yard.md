# Amendment 64: Night Yard replaces Signal as the design

- **Date:** 2026-12-11
- **Decider:** owner
- **Supersedes:** amendment 63 (round 4, Signal, 2026-12-01). Signal's decisions stay on the record as history; this amendment replaces its design direction, palette, window contract and screen-ID set.
- **Scope:** the design direction, the theme answer, the platform target, the free-only constraint, the phase C rework list, and the phase order. Everything else in the WS17 spec stands.

## 1. What the owner decided

1. **Night Yard is the design.** Not Signal, not Studio. The identity, the component library and the screens delivered on 2026-12-10 are adopted as the design of record.
2. **1.0 ships on macOS, Windows and Linux.** This overrides the earlier recommendation of macOS only. The design must therefore stop being a Mac-only window.
3. **Everything stays free.** No paid service, no paid signing, no paid hosting, for the design work and for the build.
4. **The five Signal defaults are accepted**, with two edits: the "a black theme stays out" line is void, because Night Yard is dark-first; "compare two requests" stays out until after 1.0.
5. **The opaque window wins.** `macOSPrivateApi` is not enabled. No private API in the shipped app.
6. **Usability testers are the owner's work colleagues.** T17.J9 runs with the owner plus colleagues who have not used the app.
7. **The repository may be created before the name is chosen**, and renamed later. The final name, domain and trademark check stay deferred to T17.K0.
8. **The share-link default is Cloudflare quick tunnels**, behind the pluggable `ShareProvider` interface. The owner's own relay stays an option for team mode, not the default.

## 2. Status line

The spec's status line becomes:

> Status: **Phase A done. Phase B done. Phase C built on Signal and now scheduled for rework to Night Yard (this amendment). Phases D to L are planned against Night Yard.**

## 3. Design assets to commit before any task cites them

Night Yard currently exists only as delivered files, not in the repository. Commit, in the same PR as this amendment:

- `specs/ws17-backend-app-v2/designs/5-night-yard.html`, the self-contained design system: identity, tokens, component library, and every screen.
- `specs/ws17-backend-app-v2/designs/5-night-yard-tokens.json` and `5-night-yard-tokens.css`, the copyable token sets.
- A **Coverage table** in the design, mapping every task in phases C to J to a Night Yard screen with a stable ID. This is the blocking gap: the current tasks cite Signal IDs (A1–A19, E1–E16, R1–R11, D1–D11, T1–T7, S1–S10, C1–C4, X1–X6). Without a Night Yard ID set, no task from D onward has an acceptance reference, and the reviewer checklist cannot be run.

Until the Coverage table exists, phases D to J can still take engine-side work (D0 and the engine halves of E, F, G, H) but no screen work.

## 4. Theme answer

Night Yard is dark-first. The product rule that every phase ships a light theme with WCAG AA contrast stays, so the amendment requires:

- A **light mapping of the Night Yard tokens**, produced from the dark set with the same semantic names, checked for AA in both themes (ink on page, secondary on page, accent on panel, on-accent on accent, selection, status colours on panel and on their soft tints, and control borders at 3:1).
- **Dark is the default**; light is a first-class switch, not a fallback.
- The "black theme stays out" line is removed. Night Yard's dark surface is the default theme, not an extra.

## 5. Cross-platform contract

Every screen must be specified at three window chromes:

- **macOS:** the native window the design was drawn for.
- **Windows:** system window buttons, no traffic lights, no sidebar material through the frame.
- **Linux:** system window buttons, no window effects.

Rules:

- No `macOSPrivateApi`. The window is opaque on all three. Any translucency in the design is drawn inside the window, not by the OS.
- **Font stack:** the design's display and text faces ship with the app; the system fallback is `-apple-system`, `Segoe UI` on Windows and `Cantarell`/`Ubuntu` on Linux. SF Pro is never required for correct layout.
- **Keyboard:** shortcuts are written per platform (`⌘` on macOS, `Ctrl` on Windows and Linux). The command registry from T17.C11 gains a platform map.
- **CA trust flows:** Keychain on macOS, the Windows certificate store, and `nssdb` on Linux. The Devices screens (F2) and the onboarding HTTPS step (J2) each need a per-OS path and a per-OS honest "what you still do by hand" line.
- **Packaging:** `.dmg` (macOS), `.msi`/NSIS (Windows), `.AppImage` and `.deb` (Linux). One CI job per OS.

## 6. Free-only constraints, and the honest conflict

The free-only rule is compatible with three platforms only if the app ships **unsigned**, so this amendment records the trade:

- **macOS:** signing and notarization need the paid Apple Developer Program. Unsigned builds trigger Gatekeeper and need a documented right-click-open step on first launch.
- **Windows:** an OV or EV code-signing certificate is paid. Unsigned installers trigger SmartScreen.
- **Linux:** no signing authority is required; `.AppImage` and `.deb` ship free.
- **CI:** GitHub Actions is free without practical limit on a public repository. On a private repository the included minutes are finite and macOS runners are billed at a multiple of Linux, so a three-OS matrix on a private repo will exhaust them. The free path is a public repository, or building macOS locally and running Windows and Linux jobs only on release tags.
- **Still free and used:** Cloudflare quick tunnels, the Tauri updater signing key, the Tauri bundlers, the docs site on a free static host.
- **Revisit when:** the app has users. The Apple fee buys away the first-launch warning; that is a product decision, not an engineering one.

`T17.K2` is rewritten to: "unsigned builds on all three OSes, documented first-launch steps per OS, one CI job per OS, and a paid-signing decision deferred until after 1.0."

## 7. Rework list for phase C

Phase C is built and merged on Signal. These are the rework tasks; they replace C7 to C11 in place, keeping the same task IDs so the history stays readable.

- **T17.C7 (rework)** Night Yard tokens: replace the Harbor values with the Night Yard set, add the light mapping, keep the parity and contrast tests, and delete the Harbor-only tokens.
- **T17.C8 (rework)** Cross-platform window: one window contract with three chrome variants, opaque on all three, no private API. Delete the `sidebar` window effect and the traffic-light inset from the shared layout.
- **T17.C9 (rework)** Night Yard shell: the sidebar, toolbar and places rebuilt to the Night Yard screens, with the Coverage-table IDs as the acceptance reference. Persisted state keeps its version and gains a migration if the route shape changes.
- **T17.C10 (rework)** Remove what only Signal used: the macOS material rules, the segmented-control variant if Night Yard does not use it, and any Studio leftovers still referenced.
- **T17.C11 (rework)** Commands and menus with the per-platform shortcut map, and the tray and menu-bar equivalents per OS.

Done when: the reviewer checklist runs against Night Yard IDs, the three window chromes are shown for every top-level screen, both themes pass the contrast tests, and no Signal-only token or component is imported.

## 8. Revised phase order

1. **D0 first.** The engine contracts for request-matched scenarios (`when` conditions, `matchedBy`, header and example-body fields) do not depend on the design. Starting D0 immediately keeps engine progress moving while the design rework happens.
2. **Amendment PR:** this document plus the Night Yard design files and the Coverage table.
3. **C7 to C11 rework**, in that order, one commit each.
4. **D1 to D5**, then E, F, G, H, I, J, K, L in the spec's existing order, all against Night Yard IDs.
5. **K0 (name)** can run any time before the first public release. The repository may exist and be renamed before then.

## 9. What this amendment does not change

- The frozen identifiers: `x-tempo-*`, `TEMPO_*`, `~/.tempo-local-backend`, `tlb_`, the bundle identifier, and the HKDF label.
- The product rules other than the two named above: selection-based actions, no tab piles, truthful labels, the guide kit, contracts-first, backend-folder compatibility, and safe-for-agents writes.
- The scope of phases D to L as written, and the decision that research-only features stay out.
- The share-link feature itself; only its default provider is decided here.

## 10. Still open

- The final name, domain and trademark (T17.K0).
- The repository creation date and its visibility (public is the free CI path).
- ~~The Night Yard Coverage table~~ produced on 2026-12-11: `designs/screen-ids-night-yard.md` and `designs/screen-ids-night-yard.json` (68 IDs: 15 drawn, 53 to design; 64 task rows).

## 11. Decisions taken on the owner's go-ahead (2026-12-11)

Night Yard draws 15 states and no screen inventory, so the screen-ID set and Coverage table had to be produced before any phase D screen work. Producing them forced three decisions. The owner's message of 2026-12-11 ("كمل أي حاجة ناقصة") is recorded as the go-ahead for them, not as a separate ruling: each one follows a decision he had already made, that Night Yard is the design of record and that phase I is deferred. Each is reversible; say so and it goes back.

1. **The five places.** Night Yard's places win: Home, Mocks, Content, Agents and Share. `Data` becomes `Content`. `Traffic` and `Settings` stay, reached as drill-downs from the backend card on Home. This changes the information-architecture section and the acceptance references for T17.D1 to T17.D4.
2. **Share stays hidden.** No Share place and no tunnel row on the Home card until phase I is un-deferred. T17.I1 to T17.I3 keep their IDs for that day, and the Share states in `designs/5-night-yard.html` stay as reference.
3. **Traffic and Settings get a design pass first.** No screen work in T17.D3 or T17.D4 until the states for T1 to T6 and S1 to S8 exist.

The ID set that records them is `designs/screen-ids-night-yard.md` (68 IDs: 15 drawn, 53 to design; 64 task rows from C12 to L4).
