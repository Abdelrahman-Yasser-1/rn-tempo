# Local backend

This folder is the app's local backend, served by [Mockrain](https://github.com/Abdelrahman-Yasser-1/mockrain): a real HTTP API (sign-in, refresh, profile, users, 100 products, OTP, app config, media upload, notifications, a stats handler and a "What's new" content type) that you edit in an app instead of in code.

Sign in as `emilys` / `emilyspass`.

## Open it

- **Desktop app:** open Mockrain and choose this folder (`backend/`).
- **Any OS, in the browser:** `yarn mockrain web` prints a one-time login code and opens the dashboard on `127.0.0.1`. Add this folder as a backend there.
- **Just serve it:** `yarn backend` serves it on `http://localhost:8555`, the address in `.env.dev`. `yarn backend:https` does the same over HTTPS, once there is a certificate in `.data/certs`.

It keeps what you do in `.data/`. Delete that folder to start again from the seed.

## What to commit

| Path           | Commit? | What it is                                                           |
| -------------- | ------- | -------------------------------------------------------------------- |
| `backend.json` | yes     | The definition: collections, endpoints, scenarios, users, content.   |
| `seed/`        | yes     | Seed rows (`products.json`, `notifications.json`).                   |
| `handlers/`    | yes     | JavaScript handlers for endpoints of type `handler`.                 |
| `engine/`      | yes     | The pinned Mockrain package file that `package.json` installs.       |
| `.data/`       | **no**  | The database, certificates, logs and uploads. It is git-ignored.     |

## Removing the CMS module

`tempo feature remove cms` deletes only the app's code (`src/services/cms`, `src/features/whats-new`, the `whats-new` locale files and the `CMS_*` env keys). It never edits this folder: the `announcement` content type and its seeds stay in `backend.json`, because the backend is shared infrastructure that other features or your team may use. Delete the content type here yourself if you no longer want it.

The same is true for `tempo feature remove help-center`: the `help_article` content type, the `support.send` endpoint stay. The app and the server call the type `help-article`. Mockrain allows no dash in a name, so here it has a `_`, and the app finds it under both names.

## Accounts

These routes do what the server does, so what you see on a phone is real:

- **Forgot password** gives a code, always `123456`. It works once and for ten minutes, sets the new password and ends every session.
- **Delete account** checks the password and removes the person with everything they own. If you deleted Emily, delete `.data/` to get the account back.

Two statuses differ from the server, and the app reads both: a name that is taken is 409 here and 422 there, and a wrong password while you are signed in is 400 here and 422 there.

## Notifications

Emily has 36 notifications, 7 of them unread. A new account has none. The answers have the shape of the server in `server/api`, with two differences:

- The texts are only in English. The server answers in the language of the app.
- The switch for news is saved, but news stays in the list. The server hides it.

To send yourself one, add a row to the collection `notifications` in the Mockrain app. `person` is the id of the user.

## Tests

`yarn test` runs the whole Jest suite against this folder, in memory and in test mode (no delays, no random faults, a fixed clock). Each test file gets its own copy, so tests never share data. A test that needs a special answer overrides one route with MSW's `server.use(...)`.

Point the tests at another backend with `MOCKRAIN_BACKEND=<folder or https://host/b/name>` and, for a team server, `MOCKRAIN_BACKEND_KEY=<read-definition key>`.
