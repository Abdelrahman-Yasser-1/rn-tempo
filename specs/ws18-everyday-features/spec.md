---
status: implemented
owner: implementer, reviewed by the integrator
created: 2026-12-24
plan: ../PLAN.md
---

# WS18: Everyday features, Liquid Glass and motion

## Problem

A new project can sign people up, but not let them delete the account, choose a new password or read a privacy policy. Both stores ask for the first and the last. The specs of WS9 left these out because the only backend was a public test API. Since WS15 there is a server of our own, so the reason is gone.

The app also has no notification list, no help, no app lock and no profile photo, and on iOS 26 it still looks like iOS 18.

## Decisions (owner, 2026-12-24)

1. Build both groups of the proposal: what the stores require or is broken, and what most apps have.
2. Add fuller settings, a notification center and animations.
3. Liquid Glass on iOS, with a fallback on Android.
4. Animations run at 60 frames per second on iOS and Android, on the UI thread and the JS thread. It is measured, not assumed.

## Decided defaults (implementer; the owner may change them)

| Question | Answer | Why |
| --- | --- | --- |
| Which features are core? | Account, legal links, settings, new-version message | Every app needs them |
| Which are removable modules? | `notification-center`, `help-center` (requires `cms`), `app-lock`, all on by default | Not every app needs them |
| Which existing modules turn on by default? | `cms` and `file-picker` | Help articles and the profile photo need them, and they work without an account at another company |
| What if a project removes `file-picker`? | The profile photo goes with it; the rest of the profile stays | Markers, not a second module |
| Where does a new project send its requests? | To its own local backend, `http://localhost:8555` | The public test API answers 401 to "Forgot password" and has none of the new endpoints |
| And HTTPS on the local backend? | Only with `yarn backend:https` | Today a certificate switches it on by itself, which would break the default address |
| Tab bar on iOS | The system's own tab bar | Real Liquid Glass on iOS 26, the usual bar before that |
| How is it mounted? | Decided by a trial in T18.D1. React Navigation's native tabs pass neither the direction nor test ids today, and the app needs both | Arabic, and seven Maestro flows |
| Tab bar on Android | The current one | It follows the theme and works in both directions |
| Other glass | One component, `GlassSurface`, on `@callstack/liquid-glass`. Without glass it draws a solid surface with a border and a shadow | One place decides, and one line turns it off |
| Where glass is used | Only on what floats over content: tab bar, header buttons, the floating button, toasts | Apple's rule. Cards, rows and forms stay solid |
| When things move | When a person did something, or when content replaces its placeholder. Nothing moves by itself | Motion explains a change; it is not decoration |
| Push | Not part of this. The list works without Firebase | Push needs an account of the project |

## Contracts

New endpoints. The server implements all of them.

| Method and path | Who | Request | Response |
| --- | --- | --- | --- |
| POST `/auth/logout` | whoever holds the refresh token | `{refreshToken}` | `{success: true}`; ends that session |
| POST `/auth/reset-password` | public | `{email, code, password}` | `{success: boolean}`; ends every session |
| POST `/auth/change-password` | user | `{currentPassword, password}` | `{accessToken, refreshToken}`; ends every session and opens a new one; 422 when the current one is wrong |
| POST `/auth/delete-account` | user | `{password}` | `{success: true}`; 422 when it is wrong |
| PUT `/auth/me/photo` | user | `{data: base64 or null}` | `User` |
| GET `/notifications?limit=&before=` | user | | `{notifications, next}`; `next` is the `before` of the following page, or `null` |
| GET `/notifications/unread-count` | user | | `{unread}` |
| POST `/notifications/:id/read` | user | | `{success: true}` |
| POST `/notifications/read-all` | user | | `{success: true}` |
| DELETE `/notifications/:id` | user | | `{success: true}` |
| GET and PUT `/notifications/settings` | user | `{news: boolean}` | `{news: boolean}` |
| POST `/support/messages` | user | `{topic, message}` | `{success: true}` |
| PUT `/products/:id`, DELETE `/products/:id` | user | `Partial<Item>` | `Item` |
| GET `/products?sortBy=&order=&category=`, GET `/products/category-list` | public | | as today, `string[]` |

- `/auth/otp/verify` no longer uses up a `reset-password` code, because the reset checks it again. A right answer costs no try. Wrong ones count together, five for both endpoints.
- A wrong password is 422, never 401: the app treats 401 as an ended session. The mock answers 400, which the app reads the same way.
- `change-password` has the shape of Mockrain's `updateMe` action, so it works for real on the local backend too.
- Notifications page by position, not by number: rows disappear when a person swipes them away, and new ones arrive on top. A new account does not see what was sent before it existed.
- **Tables:** `Notification` (to one person or to everybody, text per language, link, topic), `NotificationReceipt` (read or removed, per person), `SupportMessage`. Everything about a person goes with their account.
- **Portal permissions:** `notifications:read`, `notifications:send`, `support:read`, `support:write`.
- **Routes:** `ResetPassword`; `ChangePassword`, `DeleteAccount`, `NotificationSettings`, `AppLock`, `Help`, `Contact`; `Notifications`, `ItemEdit`.
- **Environment:** `PRIVACY_POLICY_URL`, `TERMS_URL`, `SUPPORT_EMAIL`. A production build refuses the example addresses.

### What the local backend can do

Mockrain has actions for signing up, signing in and out, and changing a password. It has none for setting a password without the old one, or for removing an account. There `reset-password` and `delete-account` only answer: the screens can be walked through, the old password and the account stay. The docs say so.

## Acceptance criteria

The criteria of each feature are in `template/specs/<feature>/spec.md`. These are the shared ones.

### Start (AC-D-*)
- **AC-D-1** Given a new project, when the developer runs `yarn backend` and `yarn ios:dev` or `yarn android:dev`, then signing up, signing in with the new account and changing its password work, and "Forgot password" can be walked through, without a certificate and without editing a file.
- **AC-D-2** Given a dev build that cannot reach its local backend, then the message names `yarn backend`.
- **AC-D-3** Given a project created with `--with-backend`, then the app talks to its own server.

### Liquid Glass (AC-G-*)
- **AC-G-1** Given iOS 26 or later, then the tab bar, the header buttons, the floating button and toasts are real Liquid Glass.
- **AC-G-2** Given Android, or iOS before 26, then the same places have a solid surface, and nothing is missing or unreadable.
- **AC-G-3** Given Arabic, then the tab bar runs from right to left on both platforms.
- **AC-G-4** Given Reduce Transparency, then the surfaces are solid.
- **AC-G-5** Given a scrolling screen, then its last row can be scrolled clear of the tab bar, and no empty band is left above the tab bar.
- **AC-G-6** Text on every surface passes WCAG AA, in every theme, also when the theme of the app differs from the phone's.

### Motion (AC-M-*)
- **AC-M-1** Durations and springs come from one file. Animations change only `transform` and `opacity`, and never the opacity of glass or of what contains it.
- **AC-M-2** Given Reduce Motion, then things change without moving.
- **AC-M-3** Given a release build on a simulator and an emulator, when the measured actions run (open a screen, change tabs, scroll the list, swipe a row away, open a sheet, open a section, a toast), then the UI thread and the JS thread of the app stay at 60 frames per second. The docs give the method, the numbers, and what they cannot prove: the system draws the glass, and a simulator draws with the Mac's graphics chip. One run on a real iPhone and one on a real Android phone are still open until somebody makes them.
- **AC-M-4** The debug menu can show the frame rate of both threads on any phone.

### Quality (AC-Q-*)
- **AC-Q-1** Every module can be removed and added back with the CLI, alone, and the project still passes `yarn verify`.
- **AC-Q-2** All strings exist in the five languages. New translations are marked as drafts.
- **AC-Q-3** Every new screen was looked at on iOS and Android, light and dark, in English and Arabic.

## Out of scope

- Apple and Google sign-in, analytics, a rating prompt and purchases: they need new libraries, and most need accounts of the project.
- Offline sync and live updates: they stay recipes.
- Sending push notifications.
- Shared element transitions: still experimental in Reanimated.
