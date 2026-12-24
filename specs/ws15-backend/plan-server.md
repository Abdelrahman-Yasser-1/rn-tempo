# Server (part 1) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a project made with `--with-backend` has a real, deployable API that the app uses by changing only `API_BASE_URL`.

**Architecture:** `server/` is its own Yarn project, like `template/`. `server/api` is an Express app in which every endpoint is one `defineEndpoint` object (Zod schemas, access, status). Validation, OpenAPI and the contract test all read those objects. Prisma 8 talks to PostgreSQL 18; tests run on PGlite behind its socket server.

**Tech stack:** Node 24, Express 5.3.0, Zod 4.6.7, Prisma 8.0.1, pino 10.4.0, jose 6.3.1, @node-rs/argon2 2.2.2, zod-openapi 6.0.3, nodemailer 11.1.0, vitest 5.0.5, supertest 7.3.2, TypeScript 6.0.3.

**Spec:** [`design.md`](design.md), then Tier 2 of [`spec.md`](spec.md).

## Decisions made while planning

| Decision | Why |
| --- | --- |
| The folder is `server/`, not `backend/` | Every project already has `backend/` for Mockrain |
| Its own Yarn project | It must work inside a created project, where there is no monorepo |
| An access token is checked against its session on every request | Signing a user out, or disabling them, works at once. It costs one indexed read |
| A refresh token may be used again for 30 seconds | A phone that loses the reply would otherwise be signed out. After that, reuse ends the session |
| Unverified users can sign in | The app has no way back to the code screen. `emailVerifiedAt` records it |
| A verified reset code changes nothing yet | The app has no "new password" screen. The docs say so |
| Dev mail is written to `server/api/.mail/` | Codes must never be in logs (AC-B-8) |
| `yarn db:local` runs PGlite on disk | The API can be tried without Docker |
| A taken username or email is 422 with `errors[].path` | The app shows 422 as "Some of the information you entered is invalid" and 409 as "Something went wrong" |
| Lifetimes: access token 15 min, refresh token 30 days from its last use, code 10 min with 5 tries, resend 60 s | One place: `src/shared/env.ts` for the tokens, constants beside the code for the rest |
| Rate limits count per IP address. Codes also have their own limits per email address: one a minute, five tries; `TRUST_PROXY` says how many proxies to trust | Behind Caddy every user would otherwise share one address |
| The demo user, products and content need `yarn seed`, which refuses to run with `APP_ENV=prod` | `emilys` / `emilyspass` must never exist in production. Without an app-config row the API answers with values that block nobody |
| Nothing links to `packages/*` | `server/` must install inside a created project |

## Global constraints

- Only `API_BASE_URL` changes in the app: `http://localhost:4000/api/v1`.
- A project without `--with-backend` holds no trace of `server/`.
- Errors are `application/problem+json`: `{ type, title, status, detail?, errors?: [{ path, message }] }`, never a stack trace.
- Logs never hold passwords, tokens, codes, phone numbers or emails. Bodies and query strings are never logged.
- Exact dependency pins. No `any`, no `@ts-ignore`, no `console` outside scripts.
- Inside `db.transaction`, every query goes through `tx`; Prisma documents that some `db` calls there hang.
- Node `^24.11 || >=26` in `server/` (Prisma's own range), also in CI and Docker. The Prisma peers (`pg`, `temporal-polyfill`, `@prisma/orm-*`) are pinned as direct dependencies, because Yarn does not install peers.
- Tests need neither Docker nor network. Names start with `AC-B-n:` where they prove one.

## Review focus

1. The reply to a refresh is lost and the app sends the same token again: it gets new tokens, not a sign-out (Task 4).
2. `Emilys ` and `emilys`: sign-in and uniqueness ignore case and outer spaces (Task 4).
3. A search for `50%` or `a_b` finds those characters, not everything (Task 5).
4. A malformed JSON body, a body over the limit and a non-numeric id answer 400, 413 and 400, not 500 (Tasks 1 and 5).
5. The database is down: health says 503, requests get 503, and the process stays up (Task 3).

## Files

```
server/
├── package.json, yarn.lock, .yarnrc.yml, tsconfig.json, eslint.config.mjs, README.md
└── api/
    ├── package.json, prisma.config.ts, vitest.config.ts, .env.example, openapi.json
    ├── prisma/          contract.prisma + emitted files, migrations/, seed.ts, seed/*.json
    ├── scripts/         setup.ts, db-local.ts, openapi.ts
    ├── test/            app.ts (test server), contract.test.ts
    └── src/
        ├── server.ts    starts and stops the process
        ├── app.ts       createApp(deps)
        ├── versions.ts  which API versions exist
        ├── contract/    one file per feature, index.ts lists every endpoint
        ├── features/    auth, users, products, app-config, content
        └── shared/      env, logger, problem, endpoint, database, mailer, rate-limit
```

## Phase D: `ws15/d-api`

### Task 1: Skeleton (T15.D1, AC-B-8)

**Produces:**
- `loadEnv(source: Record<string, string | undefined>): Env`
- `createLogger(env: Env, destination?: DestinationStream): Logger`
- `class Problem extends Error { constructor(status: number, title: string, options?: { detail?: string; errors?: FieldError[] }) }`
- `defineEndpoint({ method, path, summary, tags, access: 'public' | 'user', params?, query?, body?, status, response })`
- `mount(router: Router, endpoint, handler: (input: { params, query, body, user, req }) => Promise<Response>): void`
- `createApp(deps: { env: Env; logger: Logger; db: Db; mailer: Mailer }): Express`

- [x] Tests (red): env rejects a missing `AUTH_SECRET`, one under 32 characters, and in prod a missing `MAIL_URL`, naming the variable and never its value; `GET /api/v1/health` is 200; an unknown path is a 404 problem; bad JSON is 400; a 200 kB body is 413; a thrown error is a 500 problem without a stack; CORS allows only `PORTAL_ORIGIN`; `AC-B-8:` a request with `authorization`, a password body and `?q=someone@x.dev` leaves none of them in the captured log.
- [x] Implement until green. Commits: `feat(api): add the server project`, `feat(api): add express skeleton`.

### Task 2: Versions (T15.D2, AC-B-4)

**Produces:** `versionedRouter(versions: Record<string, { router: Router; deprecated?: { since: Date; sunset: Date } }>): Router`

- [x] Tests (red): `AC-B-4:` `/api/v9/health` is a 404 problem; a deprecated version answers with `Deprecation: @<unix seconds>` (RFC 9745) and `Sunset: <HTTP date>` (RFC 8594); a current one has neither.
- [x] Implement. Commit: `feat(api): add versioned routing`. ADR `025-server-api-versioning`.

### Task 3: Database (T15.D3)

Models: `User`, `Session`, `RefreshToken`, `OneTimeCode`, `Product`, `AppConfig` (one row, JSON), `ContentEntry` (values per locale as JSON).

**Produces:** `createDatabase(url: string): Db`; `startTestDatabase(): Promise<{ url, stop }>`; `seedRequired(db)` and `seedDemo(db, env)` (both safe to run twice); `scripts/setup.ts` (writes `.env` with a random `AUTH_SECRET`, never over an existing one) and `scripts/db-local.ts`.

- [x] Tests (red): migrations apply to an empty database; seeding twice leaves one `emilys` and the same number of products; `seedDemo` throws with `APP_ENV=prod`; health is 503 when the database is gone.
- [x] Implement. Commits: `feat(api): add prisma schema and seed`, `build(deps): …` first.

### Task 4: Sign-in and account (T15.D4, AC-B-2, AC-B-8)

**Produces:** `requireUser` (sets `user: { id, sessionId }`), and the endpoints `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/otp/verify`, `POST /auth/otp/resend`, `POST /users/add`, `PUT /users/:id`.

- [x] Tests (red), sign-in: right and wrong password; unknown user gets the same 401 as a wrong password; `" Emilys "` works; `expiresInMins` can shorten a token, never lengthen it.
- [x] Tests (red), refresh: rotation; the old token within 30 s gives new tokens; after it, 401 and the session is still revoked afterwards (the 401 is thrown outside the transaction, or it would undo the revocation); eight refreshes at once with one token never leave the session broken (this also runs on PostgreSQL 18, because PGlite shares one connection); an access token of a revoked session is 401; a disabled user is 401.
- [x] Tests (red), codes: wrong code is `{ success: false }`; the fifth wrong try spends the code; an expired code fails; `forgot-password` answers the same for an unknown address; `resend` answers the same for an unknown address; a second resend inside 60 s sends no mail and returns the seconds left.
- [x] Tests (red), account: a new user registers, signs in and gets a complete `/auth/me` (`gender` and `image` are strings although the app sends neither); a taken username or email is 422 naming the field; another user's id is 403; the 11th sign-in in 15 minutes is 429 with `Retry-After`.
- [x] Implement. Commits: `feat(api): add auth endpoints`, `feat(api): add register and profile endpoints`.

### Task 5: Products, app config and content (T15.D4, AC-B-2)

**Produces:** `GET /products`, `GET /products/search`, `GET /products/:id`, `POST /products/add`, `GET /app-config`, `GET /content/:type`, `GET /content/:type/:idOrSlug`.

- [x] Tests (red): paging and `total`; search by title without case; `%` and `_` are plain characters; an item created with only the app's fields appears in the list with every field the app needs; `limit` over 100 is 400; `/products/abc` is 400 and `/products/999999` is 404; creating needs a sign-in, stores `quantity` as `stock` and drops unknown fields; app config returns the row; content returns the locale, lists fallback fields, hides drafts, entries before `publishAt` and after `expireAt`, answers 304 to a matching `If-None-Match`, and a 400 with `errors[0].path = "locale"` for an unknown locale.
- [x] Implement. Commit: `feat(api): add products app config and content`.

### Task 6: Proof and delivery (T15.D5, AC-B-2, AC-B-3)

- [x] `AC-B-2:` a test signs in and calls every endpoint in the contract; the app's own schemas (`template/src/features/*/`, `services/remote-config`, `services/cms`) parse each reply, and lists must not be empty (the app skips invalid entries without an error). A new endpoint without a case fails the test. The app is found at `../../template/src` here and `../../src` in a created project; a schema whose module was removed is skipped by name.
- [x] `yarn openapi` writes `openapi.json`; `yarn openapi --check` fails when it is stale. `/docs` shows it in dev and staging and is 404 in prod.
- [x] CI job `Server (lint, typecheck, test)`, and one run of the same tests on PostgreSQL 18.
- [x] The app on an Android emulator against the server: sign in, list, search, edit the profile. Adding an item was not tried on a device; a test sends the app's whole form.
- [x] Docs `server/index` and `server/api`. Commits: `test(api): check responses against the app contract`, `ci(backend): add api pipeline`, `docs(docs-content): …`.

## Phase E: `ws15/e-docker` (AC-B-1, AC-B-9)

- [x] **Task 7** Images (non-root, health check), `compose.yaml` with `dev` and `prod-like`, a Caddyfile. CI starts `prod-like`, waits for health over HTTPS and runs the seed. The portal joins in phase F.
- [x] **Task 8** Trivy fails on critical findings. The publish workflow is manual (`workflow_dispatch`) and nobody runs it before the owner agrees. Docs `server/docker` and `recipes/deploy-server`.

## Phase I, first half: `ws15/i-with-backend` (AC-B-12)

- [x] **Task 9** `.tempo.json` gets the optional `backend: boolean` (contract change, ADR `026-server-in-projects`). `--with-backend` copies `server/` from the same source as the template, leaves out `.env`, `.mail/`, `.data/`, `node_modules` and `dist`, adds the script `yarn server`, and excludes `server/` from the app's TypeScript, ESLint, Prettier, Jest and Knip. Without the flag nothing is written.
- [x] **Task 10** `tempo upgrade` includes `server/` when `backend` is true. The "New project" workflow creates one project with the server and runs both test suites. Docs `cli/create` and `getting-started/server`.
