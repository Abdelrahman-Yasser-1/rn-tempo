# WS18 tasks

Format: `- [ ] T<id> (AC…) <summary>`. Each phase is one branch and one pull request from an up-to-date `main` (amendment 52). Docs, specs and `ai/rules` ship with the task (amendment 53). Tick a box in the commit that completes the task.

**Every endpoint needs:** the contract and `endpoints`, `yarn openapi`, a case in `contract.test.ts`, a rate limit where somebody could guess, the mock in `backend.json`, the app's schema, `skipRefresh.ts` when a 401 is a plain answer, `sensitiveEndpoints.ts` when it carries personal data, `ai/rules/api.md` with `yarn ai:sync`, and the docs.

**Every phase ends with:** `yarn verify` in `template/`, the tests and lint of `server/` and the docs build when they changed, and a look at the new screens on both platforms.

## Phase A: account (`ws18/a-account`)
- [x] T18.A1 Plan: this spec, amendment 67, C12, C13 and ADR-031.
- [x] T18.A2 Server: a `reset-password` code survives the check, and `reset-password` uses it up, sets the password and ends every session in one transaction.
- [x] T18.A3 Server: `logout` ends the session of a refresh token, also when the access token has expired.
- [x] T18.A4 Server: `change-password` ends every session and answers with a new one. A wrong password is 422.
- [x] T18.A5 Server: `delete-account` removes the user, their sessions and their codes.
- [x] T18.A6 App: `ResetPassword` after the code screen. The code never appears in a link or a log. An expired code leads back to asking for a new one.
- [x] T18.A7 App: signing out tells the server with both tokens, without making the person wait. A forced sign-out and a deleted account do not.
- [x] T18.A8 App: `features/account` with `ChangePassword` and `DeleteAccount`.
- [x] T18.A9 App: privacy policy, terms and support address from the environment; shown in Settings and under the sign-up form. Production refuses the example addresses.
- [x] T18.A10 Specs and docs: `template/specs/account`, `auth`, `settings`; `features/account`, `server/api`, and a guide "Before you publish" with the answers both stores ask for.

## Phase B: local backend first (`ws18/b-local-backend`)
- [x] T18.B1 (AC-D-1) `yarn backend` serves `http://localhost:8555`, HTTPS only with `yarn backend:https`. `backend.json`, `apiSource.ts`, `.env.dev` and `.env.example` agree. Signing up stores the account.
- [x] T18.B2 (AC-D-1, AC-D-3) `yarn android:dev` forwards the port of `API_BASE_URL` when it is `localhost`.
- [x] T18.B3 (AC-D-2) A dev build that cannot reach a local backend says how to start it.
- [x] T18.B4 (AC-D-3) The CLI's next steps name `yarn backend`, or the server's commands with `--with-backend`.
- [x] T18.B5 `cms` and `file-picker` on by default. Docs: getting started, backend, troubleshooting. ADR-032.

## Phase C: frame rate monitor (`ws18/c-frame-rate`)
- [x] T18.C1 (AC-M-4) Monitor in the debug menu: both threads, average and worst.
- [x] T18.C2 (AC-M-3) A flow that runs the measured actions and reads the numbers, and the baseline before glass and motion. Done as: the flow `frame-rate` and the table in `architecture/frame-rate`. AC-M-3 itself stays open until phase L: swiping a row away and opening a section come with phases H and I, and no real phone is measured yet.

## Phase D: Liquid Glass (`ws18/d-liquid-glass`)
- [x] T18.D1 (AC-G-1, AC-G-3) Trial, then the system tab bar on iOS: Arabic order, test ids, bottom inset, dark app on a light phone. Done as: `NativeTabsNavigator`, a navigator of our own on `Tabs.Host` from react-native-screens, and `MainTabs.ios.tsx`. ADR-033 says why.
- [x] T18.D2 (AC-G-5) Every tab measures its own safe area, which removes the empty band. Done as: `TabSafeArea`.
- [x] T18.D3 (AC-G-5) `Screen` takes a header that stays in place while the content scrolls under it. Done as: the `header` prop of `Screen`, and the preset `list`.
- [x] T18.D4 (AC-G-1, AC-G-2, AC-G-4, AC-G-6) `GlassSurface`, used by header buttons, `Fab` and toasts. Done as: planned, and a toast becomes glass only when it has arrived, because glass must not fade.
- [x] T18.D5 Docs: `architecture/liquid-glass`, with how to turn it off. ADR-033.

## Phase E: motion (`ws18/e-motion`)
- [x] T18.E1 (AC-M-1, AC-M-2) One file with durations and springs, and the rules in `ai/rules/styling.md`.
- [x] T18.E2 (AC-M-1) Movement for: wrong input, finished steps, sections that open, placeholders that become content, counters, onboarding. Rows that leave come with the first list that has them, in T18.H3.
- [x] T18.E3 Forms, found while trying phase A on an iPhone: the code field loses digits when somebody types fast, so it becomes one input behind the six boxes. The Next key goes to the next field.
- [x] T18.E4 Docs: `architecture/motion`.

## Phase F: settings (`ws18/f-settings`)
- [x] T18.F1 Settings in groups, with the person on top.
- [x] T18.F2 Share the app, open its store page.
- [x] T18.F3 "New version available" from `latestVersion`, once per version.

## Phase G: app lock (`ws18/g-app-lock`)
- [x] T18.G1 Module `app-lock`: Face ID, fingerprint or the phone's code, on start and after a chosen time away. Content is hidden in the app switcher.
- [x] T18.G2 (AC-Q-1) Manifest, CLI round trip, docs. The recipe for a single secret stays.

## Phase H: notification center (`ws18/h-notifications`)
- [x] T18.H1 Server: tables, endpoints, and a notice after a password change. News that is switched on again shows what was sent in between, unread (ADR-034).
- [x] T18.H2 Portal: send to everybody or one person, in each language, and take it back. Support may look, but not send.
- [x] T18.H3 (AC-Q-1) App: list, unread count, mark as read, swipe away, settings. Module `notification-center`. ADR-034.

## Phase I: help center (`ws18/i-help`)
- [x] T18.I1 Server and portal: messages from people, open and done. Five in an hour for each person; every try counts (ADR-034).
- [x] T18.I2 (AC-Q-1) App: questions and answers from `help-article`, and the contact form. Module `help-center`.

## Phase J: profile photo (`ws18/j-photo`)
- [x] T18.J1 Server: `PUT /auth/me/photo`, and the old file goes (ADR-036).
- [x] T18.J2 (AC-Q-1) App: choose, take or remove a photo.

## Phase K: items (`ws18/k-items`)
- [x] T18.K1 Server and local backend: change, remove, sort, filter.
- [x] T18.K2 App: edit and delete, sort and category filter.

## Phase L: proof (`ws18/l-proof`)
- [x] T18.L1 (AC-Q-3) Maestro flows for the new features, and a tour in light, dark and Arabic on both platforms.
- [x] T18.L2 (AC-M-3) Frame rates measured in release builds and compared with the baseline, in the docs.
- [x] T18.L3 Close the spec; update the feature list and the plan.

## Left open
- AC-M-3 is not met in two moments: the JavaScript thread draws fewer than 60 frames in the second in which the list of items opens (52 on the iPhone simulator, 51 at worst on the Android emulator), and in the second in which a form is sent (57 and 55). The numbers are in `docs/content/docs/architecture/frame-rate.mdx`. WS19, the design refresh, has this as a criterion of its own.
- One run on a real iPhone and one on a real Android phone.
