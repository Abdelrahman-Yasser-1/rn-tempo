# Portal access: plan for phase F

**Goal:** the API of the portal. An invited person signs in with a second factor, does exactly what their role allows, and leaves a record of every change. The pages come in phase G.

**Spec:** `spec.md` (Portal, AC-B-5 to AC-B-8, AC-B-11) and `design.md`. Decisions below that the spec leaves open are marked **(call)**.

## Decisions

- **One origin (call).** The portal calls `/api` on its own address, and Caddy or Vite passes it on. The API then allows no other site at all, so the `cors` package goes. The spec asked for CORS limited to the portal, and this is stricter.
- **Off unless set up (call).** `PORTAL_ORIGIN` and `PORTAL_SECRET` belong together. With neither, every `/admin` address answers 404. With only one, the API does not start.
- **Own secret (call).** `PORTAL_SECRET` encrypts the second factors. If it came from `AUTH_SECRET`, changing that one would lock every admin out.
- **Admins are not users.** Own tables, own sessions. An admin cookie opens no app endpoint, and an app token opens no admin endpoint.
- **No half-signed-in state.** Sign-in is one request with email, password and code. Each failure gets the same 401.
- **An invite replaces what was lost (call).** Inviting the address of an existing admin again lets them set a new password and second factor. An owner is the exception: only the command line can do that.
- **Sessions end after 8 hours (call)**, and at once when the admin is disabled. A new role counts from the next request.
- **Only what the role table says.** `admin` cannot read the audit log, because the table gives it to `viewer` and `owner` only.

## Where things live

| Path in `server/api/src` | Holds |
| --- | --- |
| `contract/admin/*.ts` | Endpoints of the portal, one file per page |
| `features/admins/` | Roles, second factor, sessions, invites, `create-owner` |
| `features/audit/` | Writing and reading the log |
| `features/users/admin-routes.ts` | Search, view, disable, revoke sessions |
| `features/app-config/admin-routes.ts` | App configuration and flags |
| `shared/admin-mount.ts` | `read` and `write`: permission first, then validation. `write` runs in a transaction and must return its audit entry |

Tables: `Admin`, `AdminSession`, `AdminInvite`, `AuditEntry`.

## Endpoints, all below `/api/v1/admin`

| Endpoint | Needs |
| --- | --- |
| `POST /session`, `POST /invites/open`, `POST /invites/accept` | nothing, but the right `Origin` |
| `GET /session`, `DELETE /session` | a session |
| `GET /overview` | `overview:read` |
| `GET /users`, `GET /users/:id` | `users:read` |
| `PATCH /users/:id` | `users:disable` |
| `DELETE /users/:id/sessions` | `users:revoke-sessions` |
| `GET /app-config` | `config:read` |
| `PUT /app-config` | `config:write` |
| `PUT /flags` | `flags:write` |
| `GET /admins`, `PATCH /admins/:id`, `GET /invites`, `POST /invites`, `DELETE /invites/:id` | `admins:manage` |
| `GET /audit` | `audit:read` |

## Tasks

- [x] **Task 1: settings and second factor.** `PORTAL_ORIGIN`, `PORTAL_SECRET`, `yarn setup`, `.env.example`. `totp.ts`: new secret, encrypt, decrypt, check with the last used step. Tests: the vectors of RFC 6238, a code works once, one step of clock drift, a changed ciphertext fails.
- [x] **Task 2: tables and roles.** Migration. `roles.ts` with the permission table.
- [x] **Task 3: sessions.** Sign-in, sign-out, lockout, `Origin` check, cookie. Tests: exact cookie attributes in prod, 5 failures lock for 15 minutes and survive a restart, wrong passwords and wrong codes both count, the same answer for each failure, both crossings between app and portal.
- [x] **Task 4: mount and audit.** `read` and `write`. Tests: a denied call is 403 even with wrong input, a write without its entry does not compile, a failed write leaves no entry.
- [x] **Task 5: admins and invites.** Tests: an invite works once and expires, no route gives or touches `owner`, a changed role applies to the next request.
- [x] **Task 6: `create-owner`.** Asks for email, name and password, shows the setup key, and saves only after a right code. Run again, it resets that owner.
- [x] **Task 7: users, configuration, flags, overview, audit log.** Tests: the app reads the new configuration, wrong versions and addresses are refused, two writes at once keep both, the log holds no email or name of a user.
- [x] **Task 8: every role and permission.** The table is written by hand in the test. Allowed means the expected 200 or 201.
- [x] **Task 9: docs.** `server/portal-access`, `server/api`, `recipes/deploy-server`, ADR, OpenAPI with the cookie.

Tests with eight requests at once, on real PostgreSQL: lockout, one code used twice, one invite accepted twice.
