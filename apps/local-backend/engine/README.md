# Local backend engine

The engine behind the local backend app (WS15 Phase Y). It serves a **backend folder** as a real API: a
`backend.json` definition, a SQLite database (`node:sqlite`, no native addon), HTTPS, a request log and
generated OpenAPI docs. There is no UI here; the desktop app (Y4) spawns `serve` and talks to its admin port.
The full user guide arrives in Y6.

```
my-backend/
  backend.json        # definition (committable)
  seed/*.json         # optional seed rows (committable)
  .data/              # db.sqlite, certs/, logs/  (gitignored by its own .gitignore)
```


## Branding: one file

Edit `apps/local-backend/brand.json`, then run
`yarn workspace @rn-tempo/local-backend brand:apply` from the repo root. This
writes the committed TypeScript `BRAND`/`LEGACY` and Rust constants and patches
package, Tauri/Cargo, HTML and Docker/Compose/Caddy metadata. Current text stays
the same; source consumers migrate in the next phase B task, not here. CI branding fields are
recorded for the later rename; workflows and commitlint are not patched.

`yarn workspace @rn-tempo/local-backend brand:check` checks output drift and
hardcoded display names in source. `brand.allowlist.json` records existing
files with literals: remove each entry once migrated. New files with literals
and stale entries fail. This file-level guard excludes docs, Markdown, specs,
tests, generated/build outputs and frozen identifiers; it does not catch extra
literals inside an already-listed file. Metadata checks cover explicit patch
targets, not arbitrary JSON/TOML/YAML. Apply never updates the allowlist.

`legacy` is independently pinned in `brand.schema.json` until T17.K0. Never
derive the HKDF label or snapshot kind from branding. An intentional migration
requires `--allow-legacy-change` and a reviewed snapshot update. For isolated
runs, pass `--root <local-backend-dir>` and `--brand <file>` (relative to that
root, or absolute). Apply writes only changed files.

## Commands

```sh
node src/cli.ts create <dir> [--name shop] [--preset empty|crud-starter|products|tempo-template|shop-demo] [--port 8443]
node src/cli.ts certs  <dir>                  # mkcert leaf certificate in <dir>/.data/certs (no trust store is changed)
node src/cli.ts check  <dir> --openapi <file> [--json]   # exit 1 when the backend differs from the file
node src/cli.ts types  <dir> [--out <file>]   # TypeScript types for an app that calls the backend
node src/cli.ts expect <dir> --file <expectations.json> [--since <iso>] [--json]   # exit 1 when a request check fails
node src/cli.ts run    <dir> <collection> [--env <name>] [--var name=value]... [--base-url <url>] [--junit <file>] [--json]   # exit 1 when a request fails
node src/cli.ts export <dir> --to openapi|postman [--out <file>] [--base-url <url>]   # stdout without --out
node src/cli.ts snapshot export <dir> <file.zip>
node src/cli.ts snapshot import <file.zip> <dir> [--no-certs]   # into a new or empty folder
node src/cli.ts trust  mac | ios [--device UDID] | android [--serial ID]   # explicit; mac runs `mkcert -install`
node src/cli.ts web    [--backends-dir <dir>] [--admin-port 8555] [--no-open]   # the dashboard in a browser, several backends
node src/cli.ts mcp    [<dir>] [--backend <name>]   # MCP over stdio for an AI agent (see "MCP server")
node src/cli.ts serve  <dir> [--port 8443] [--http] [--admin-port N] [--no-watch] [--parent-stdin] [--mcp-port N] [--no-mcp]
```

`serve --parent-stdin` stops the engine when its stdin closes (the desktop app keeps the pipe open, so a crashed
app does not leave an engine running). The public listener also answers `GET /__ca.pem` with the public half of the
local CA (`.data/certs/rootCA.pem`) so a phone can install it; nothing else from `.data` is served.

`serve` listens on `0.0.0.0:<port>` (HTTPS when `.data/certs` holds `cert.pem` and `key.pem`, otherwise
HTTP with a notice). It prints **one JSON line** on stdout when ready, with the admin port and a per-launch
token. Nothing else ever prints the token.

## backend.json

Validated by a Zod schema (`src/schema.ts`); the JSON Schema is `schemas/backend.schema.json` (`yarn schema`
rewrites it, a test keeps it in sync).

- `collections[]`: `name`, `fields[]` (`string number boolean date enum json relation media`, `required`,
  `unique`, `default`, `enumValues`, `relationTo`), optional `seed` (rows, or a file in `seed/`). Names match
  `^[a-z][a-zA-Z0-9_]{0,62}$`; they are the only text that becomes an SQL identifier, and always quoted.
- `endpoints[]`: `id`, `method`, `path`, `type`, `auth`, `scenarios`, plus type settings.
  - `crud`: `collection`, `action` (`list get create update delete`), `listShape` (`dummyjson` or `paged`),
    `searchFields`, `hiddenFields`, `unknownFields`, `deleteMarkers`, `aliases` (for example `/products/add`).
  - `static`: `status`, `headers`, `body`.
  - `auth`: `action` is `login refresh me logout register updateMe forgotPassword otpVerify otpResend`; see
    "App users and auth" below.
  - `users`: `action` `add` (`POST /users/add`), `update` (`PUT /users/:id`), `get`: the C13 user routes on
    the built-in app users.
  - `upload`: `maxBytes`, `multiple`. `download`: the path needs an `:id` segment. See "Media" below.
  - `handler`: `file` (`handlers/<name>.js`), `timeoutMs` (default 5000, at most 30000). See "Handlers" below.
  - `sse`, `websocket`, `graphql`: server-sent events, WebSocket (echo or rules) and GraphQL with subscriptions over
    graphql-transport-ws. They listen to the data change events (`products.created`, ...) of the backend. See
    "Live data: SSE, WebSocket and GraphQL" in the user guide (`docs/content/docs/backend/local-backend.mdx`).
- Paths starting with `/__` are reserved for the engine (`/__health`, `/__docs`).

List queries: `limit`/`skip` or `page`/`pageSize`, `sort=field` / `-field` (also `sortBy`+`order`), equality
filters `?field=value`, `q` search. Errors are `application/problem+json` naming the field.

## Scenarios

Scenarios (`status`, `delayMs`, `body`, `headers`, `when`, `then`) are alternative responses for an endpoint. The
built-ins (`notFound`, `serverError`, `slow`...) exist on every endpoint. A request gets one in this order:

1. the `x-tempo-scenario` header (an unknown name is a 400 listing the options);
2. where an earlier scenario's `then` handed over;
3. the scenario forced for the endpoint with the admin API (`PUT /scenarios/:endpointId`);
4. the first scenario, in definition order, whose `when` conditions all match;
5. otherwise the normal response.

`when` holds up to 20 conditions `{ part, name, test, value }`. `part` is `query`, `header` (name matched
without case), `body` (name is a JSON path such as `$.items[0].sku`; a body that is not JSON matches nothing)
or `param` (a path parameter). `test` is `equals`, `contains`, `present`, `missing` or `matches` (a regular
expression, tried on at most the first 10,000 characters); `equals`, `contains` and `matches` need a `value`.
A `matches` pattern is checked strictly when the definition loads, because it runs on what any caller sends:
at most 200 characters, no back-references or lookarounds, no repeated group that itself repeats or has
alternatives (`(a+)+`, `(a|aa)*`), and at most two unbounded repeats (`*`, `+`, `{n,}`). Non-string body values are compared as their JSON text. A scenario
without `when`, or with an empty list, never matches by itself, and neither do the built-ins. A matched
scenario's `delayMs` applies as it does for the header. The request log records `matchedBy`: `header`,
`then`, `forced`, `when` or `normal`.

`then` makes a scenario stateful: `{ "after": 2 }` hands over once the scenario has answered two requests in a
row, and `{ "when": [...] }` hands over after the first request that matches every condition (that request still
gets the scenario). `then.scenario` names the next scenario, the endpoint's own or a built-in; without it the
next requests get the normal response. So `"flaky": { "status": 500, "then": { "after": 2 } }`, forced or picked
by `when`, fails twice and then succeeds. Requests count when their scenario is chosen, so requests sent together
still hand over after exactly that many. The hand-over wins over a forced scenario and `when` matches, and holds
until the endpoint's scenario is forced or cleared with the admin API, a test kit session is reset, or the
definition changes. Header requests are one-offs: they don't count, and a normal response ends a run.

`request.headers` (`name`, `required`, default `false`, `example`; at most 50) and `request.example` describe
what an endpoint expects. They become header parameters and the request body example in the OpenAPI export.
When a request leaves out a `required` header, `missingHeaders` decides: `log` (the default) responds as usual
and lists the missing headers in the request log entry (`missingHeaders`); `reject` responds 400 naming them
(`headers.<name>`). Set it for the whole backend (top-level `missingHeaders`) or for one endpoint
(`request.missingHeaders`: `inherit`, `log` or `reject`); the endpoint's own setting wins. Like the other
request checks, it applies to static endpoints when the endpoint itself responds, not when a scenario does.

`request.params`, `request.query` and `request.body` (JSON Schemas, filled in by an API import) say what a valid
request looks like (T17.H4). When a request breaks them, `invalidRequests` decides: `log` (the default) responds as
usual and lists the wrong fields in the request log entry (`requestIssues`: `{ path, message }`, such as
`body.name`), which Traffic marks; `reject` responds 400 with the same list in `errors`. A body that is not JSON is
noted as `body` or refused the same way. Set it for the whole backend (top-level `invalidRequests`) or for one
endpoint (`request.invalidRequests`: `inherit`, `log` or `reject`); the endpoint's own setting wins.

## App users and auth

Built-in tables (their names start with `_`, which no collection name can) live in the same SQLite file:
`_users`, `_refresh_tokens` (and `_media`). A request to a `bearer` endpoint is verified for real now.

- **Passwords**: scrypt (`N=16384, r=8, p=1`, a random salt), stored as `scrypt$N$r$p$salt$hash`, so the
  parameters can change later. Verification is constant time, and a missing user costs the same work as a wrong
  password. The hash never appears in any response, admin routes included (tested).
- **Access token**: a JWT HS256 made with `node:crypto`, payload `{ sub, iat, exp, typ: "access" }`. Only
  `alg: HS256` is accepted (`none` and every other algorithm are refused), the signature is compared with
  `timingSafeEqual`, and `exp` must be a finite number after `iat` and in the future. The secret is 32 random bytes in
  `.data/secrets.json` (mode 0600, created with `O_EXCL|O_NOFOLLOW`, never logged, never returned). Removing the
  file signs everyone out. A disabled or deleted user is refused on the next request, even with a valid token.
- **Lifetimes**: `auth.accessTtlMin` (30) and `auth.refreshTtlDays` (30). C13's `expiresInMins` is honoured but
  clamped to `min(requested, auth.maxAccessTtlMin (60), 1440)`.
- **Immediate sign-out**: each user has a `tokenVersion`, put in the access token as `ver`. A token whose `ver` is
  not the current one is refused. The version is bumped by a password change (`updateMe`, admin reset), disable and
  enable, revoke-all and "log out everywhere", so tokens already issued stop working at once. `updateMe` with a
  new password also revokes all refresh tokens and answers with a fresh `accessToken`/`refreshToken` pair.
- **Refresh tokens** are opaque random strings, stored as a sha256. Every refresh rotates: the old token is
  revoked and a new one issued in the same family. Using a revoked token revokes the whole family and answers
  401. A sign-in starts a new family. `logout` revokes the given token's family, or every session of the caller.
- **Answers match C13**: `login` is `User & { accessToken, refreshToken }`, `refresh` is `{ accessToken, refreshToken }`,
  `me` is `User`. Wrong credentials are `400 { message: "Invalid credentials" }`; a disabled user is 403.
- **Mocks kept**: `forgotPassword` always answers `{ success: true }`; `otpVerify` accepts `auth.otpCode`
  (default `123456`); `otpResend` answers `retryAfterSec` from `auth.otpResendSec` (60).
- **Seeding**: `auth.seedUsers` (`username`, `password`, optional profile fields). Passwords are hashed on
  seed. A username is seeded once; deleting a seeded user keeps it deleted.
- **`ownerField`** on a `crud` endpoint (needs `auth: "bearer"`): lists show only the caller's rows, other rows
  answer 404, and writes force the field to the caller's id.
- **Admin routes**: `GET/POST /users`, `GET/PUT/PATCH/DELETE /users/:id`, `POST /users/:id/password`,
  `.../disable`, `.../enable`, `.../revoke`, `GET /sessions` (no hashes), `DELETE /sessions/:id`.
- **Logs**: the engine redacts `password`, `passwordHash`, `token`, `accessToken`, `refreshToken`, `secret`, `jwtSecret`,
  `code` and more by key name at any depth. `code` stays redacted (it is only the request log; the OTP check
  itself still sees it), because an OTP is a credential.

## Media

- **Storage**: files live at `.data/media/<id[0..2]>/<id>`, `id` being 16 random bytes in hex, with their metadata
  (`originalName`, `mime`, `size`, `sha256`, `createdAt`, `uploadedBy`) in the `_media` table. No path is ever
  built from a request: a download id must match `^[0-9a-f]{32}$`, and names are metadata only (folders and control
  characters are stripped). An upload streams to `.data/media/.tmp` (`O_EXCL|O_NOFOLLOW`), then is renamed into place;
  leftovers of a crash are removed at start.
- **`upload` endpoint**: a multipart `file` field (several parts when `multiple: true`, answering `{ files }`), or a raw
  body whose `Content-Type` is the file's type (name from `?name=` or `x-file-name`). It answers
  `201 { id, url, name, mime, size }`. The limit is `media.maxBytes` (100 MB) or the endpoint's `maxBytes`, enforced as
  bytes arrive: the temp file is deleted and the answer is `413` (`connection: close`). A declared `Content-Length`
  over the limit is refused before anything is read. A multipart request with several files keeps all or none.
- **Type**: from the bytes (png, jpeg, gif, webp, bmp, ico, tiff, heic, avif, mp4, mov, webm, avi, mp3, wav, ogg, flac,
  m4a, pdf, zip, gzip, svg, html, json), else the declared type (sanitized to `type/subtype`), else `text/plain` for
  text, else `application/octet-stream`.
- **`download` endpoint** (`GET /media/:id`): `Content-Type`, `Content-Length`, `ETag` (304 on `If-None-Match`),
  `Accept-Ranges`, one `Range` (206, or 416 with `Content-Range: bytes */size`; several ranges get the whole file),
  `X-Content-Type-Options: nosniff`, a sandboxing `Content-Security-Policy`, and `Content-Disposition` that is
  `inline` only for images (not SVG), video and audio; everything else, SVG and HTML included, is `attachment`, with
  an ASCII `filename` and an RFC 5987 `filename*`.
- **`media` fields** store ids (and a write is refused when the file does not exist). A crud endpoint's `media`
  setting shows them as the `id` (default), a `url`, or an `object` `{ id, url, name, mime, size }`. URLs point at the
  first `download` endpoint (else `/media/<id>`).
- **Admin routes**: `GET /media` (paging, `type=image` or `type=image/png`, `q`), `GET /media/:id`,
  `GET /media/:id/file`, `POST /media` (upload), `DELETE /media/:id` (removes the file), `GET /media/usage`, and
  `GET /media/:id/used-by` (`{ uses }`: each table record and content entry whose `media` field holds the file).

## Handlers

A `handler` endpoint runs your JavaScript: `handlers/<name>.js` exports `default async function (ctx)`.

**Handlers are trusted code, not a sandbox.** They run in a worker thread so a loop or a crash cannot stop the
engine (heap limit 128 MB, hard timeout through `worker.terminate()`), but they can read files, use the network and
spawn processes like any Node program. Only open backends you trust.

```js
export default async function (ctx) {
  const total = await ctx.db.count('products');
  ctx.log.info('counted', { total });
  return { status: 200, headers: { 'x-total': String(total) }, body: { total } };
}
```

- **Answer**: `{ status, headers, body }` (an object with only those keys and a numeric `status` from 200 to 599), or any
  other value as the body of a 200 (`undefined` is a 204). A string body with a non-JSON `content-type`, or a
  `Uint8Array`, is sent as is.
- **`ctx.req`**: `{ method, path, params, query, headers, body, user }`. `headers` are the real ones, authorization
  included (the handler is trusted). `body` is the parsed JSON, or the text. `user` is `{ id, username }` on a `bearer`
  endpoint.
- **`ctx.db`**: `list(collection, { where, q, sort: '-price', limit, skip }) -> { rows, total }`, `get`, `count`,
  `create`, `update` (a patch), `delete`. Calls go to the main thread, which owns SQLite, and use the same
  validation and parameterized statements as `crud`. There is no raw SQL.
- **`ctx.users.count()`**: how many app users exist (only the number).
- **`ctx.media`**: `get(id)` and `url(id)`. **`ctx.log`**: `debug info warn error (message, fields)` into
  `.data/logs/engine.log`, fields redacted. `console.log` output is logged too. **`ctx.scenario`**: the picked scenario.
- **Where**: the file must resolve (`realpath`, links included) inside the backend's `handlers/` folder, or the answer is
  a 500. Imports between files in `handlers/` work.
- **Timeout and errors**: a handler that exceeds `timeoutMs` is killed (504, logged, the engine keeps serving). A
  throw, an uncaught error or running out of memory is a 500 with the message.
- **Hot reload**: `handlers/` is watched, and every file is also checked by its modification time per request;
  after a change the workers are replaced, so the next request runs the new code (helpers included).

## Content (CMS)

Content types with typed fields and per-locale entries, with draft, published and scheduled states. It is the
data behind the WS16 `tempo` CMS adapter and the template's "What's new" screen.

**In `backend.json`:**

```json
{
  "content": { "mount": "/content", "locales": ["en", "ar"], "defaultLocale": "en" },
  "contentTypes": [
    {
      "name": "announcement", "label": "Announcement", "localized": true,
      "fields": [
        { "name": "title", "type": "string", "required": true },
        { "name": "body", "type": "richText" },
        { "name": "image", "type": "media" }
      ],
      "seed": [{ "slug": "welcome", "status": "published", "values": { "en": { "title": "Hello" } } }]
    }
  ]
}
```

- `content.locales` defaults to the template's languages (`template/src/locales`: `en`, `ar`); `defaultLocale` must be
  one of them. `content.mount` (default `/content`) goes after `basePath`. No endpoint path (or alias) may sit
  under the mount once there is a content type: the schema refuses it, naming the endpoint.
- A type has `name`, `label`, `fields[]`, `localized` and optional `singleton` (at most one entry) and `seed`
  (entries made once, when the type is first added, and checked then against the type; each has `slug`, `status` and
  `values` per locale). An old seed that no longer fits a changed type is ignored, so it never blocks an edit.
- **Field types**: `string`, `text` (long), `richText` (**Markdown text, stored as written, never HTML**: render it
  with HTML disabled), `number`, `boolean`, `date` (ISO 8601), `enum` (`enumValues`), `media` (a media id that must
  exist), `json`, `list` (a list of strings). Each field has `required` and `default`. A draft may leave a required
  field empty; **publishing needs the required fields in the default locale**.
- A type that is not localized keeps its one set of values under the default locale.

**Storage** (the same SQLite file, so a snapshot carries it): `_content_entries` (`id`, `type`, `slug`, `status`
`draft|published|scheduled`, `publishAt`, `createdAt`, `updatedAt`, `version`), `_content_values` (`entryId`, `locale`,
`data` JSON checked against the fields) and `_content_versions` (the last **10** versions of each entry: the slug and
all locales' values after each create, save or revert). `version` counts every change of the content. Published
entries are served from the entry's current values, so saving a published entry changes what clients see; **revert**
puts an older version back (as a new version) and keeps the status. **Unpublish** only hides the entry (back to
`draft`), its content stays.

**Scheduling**: `schedule` needs a future time and sets `status: "scheduled"` with `publishAt`. Entries whose time has
come become `published` on **every public read** and on a **30 second timer** (`SCHEDULE_TICK_MS`); both use the
engine's injectable clock, so the tests run without waiting.

**Public API** (no sign-in, `GET` only, published entries only; `HEAD` works, other methods answer 405 with
`Allow: GET`). Where `WS16` fixes no field-level shape, this is it, so the `tempo` adapter reads exactly this:

| Request | Answer |
|---|---|
| `GET <mount>` | `{ locales, defaultLocale, types: [{ name, label, localized, singleton, fields: [{ name, type }] }] }` |
| `GET <mount>/<type>?locale=ar&limit=20&skip=0&cursor=&sort=-publishedAt` | `{ items: Entry[], total, limit, skip, nextCursor }` |
| `GET <mount>/<type>` (a singleton type) | one `Entry` (404 until published) |
| `GET <mount>/<type>/<idOrSlug>?locale=ar` | one `Entry` (a numeric value is the id, so a slug is never only digits) |

```json
{
  "id": 1, "type": "announcement", "slug": "welcome", "locale": "ar",
  "availableLocales": ["en", "ar"], "fallbackFields": ["image"],
  "publishedAt": "2026-11-18T10:00:00.000Z", "updatedAt": "2026-11-18T10:00:00.000Z",
  "fields": { "title": "...", "body": "Markdown", "image": { "id": "…", "url": "https://…/media/…", "name": "a.png", "mime": "image/png", "size": 1234 }, "ctaLabel": null, "ctaUrl": null }
}
```

- Values sit under `fields`, so a field can have any name. `media` fields are `{ id, url, name, mime, size }` (the
  URL is absolute, from the request's host) or `null`; an empty field is `null`.
- **Locale fallback is per field**: a field the requested locale leaves empty (or never filled) shows the default
  locale's value and is named in `fallbackFields`. An unknown `locale` is a 400. `availableLocales` are the locales
  with real values.
- `limit` is 1 to 100 (default 20); `cursor` is the `nextCursor` of the previous page (`null` on the last), `skip`
  does the same by number. `sort` is `publishedAt` or `updatedAt`, `-` for newest first (default `-publishedAt`); the
  admin's name `publishAt` also works.
- Every answer has a weak `ETag` (`Cache-Control: no-cache`); a matching `If-None-Match` answers 304.
- The content routes are in the OpenAPI document and Swagger UI; the contract check lists them as **extra**.

**Admin routes** (`/__admin/content/...`, token only; the public port answers 404 for all of them):
`config`; `types` (`GET`, `POST`, `GET/PUT/DELETE /:name`, `POST /:name/fields`, `DELETE /:name/fields/:field`,
`POST /:name/fields/:field/rename`); `entries` (`GET ?type&status&q`, `POST`, `GET/PUT/DELETE /:id`,
`POST /:id/publish`, `/unpublish`, `/schedule {publishAt}`, `/revert {version}`, `GET /:id/versions`,
`GET /:id/versions/:version`). A `PUT` of an entry replaces the values of each locale it names (`null` removes a
locale). Field changes migrate the stored JSON with the definition: values of a removed or retyped field go, a
renamed field's values move, a new field's `default` fills existing values, a type that stops being localized keeps
only the default locale, and a locale removed from `content.locales` loses its values. **Anything that deletes
data answers 409 with `lost`** (kinds `contentField`, `contentType`, `contentLocale`) until `?confirm=true`, like a
collection; a `backend.json` edit that would do it is refused. A type cannot become a singleton while it has
several entries.

## Presets

`create <dir> --preset empty|crud-starter|products|tempo-template|shop-demo`. The engine exports `presets` (`{ id, name, description }[]`)
so the desktop app can list them. A preset is plain data written at create time: a `backend.json`, optionally
`seed/*.json` and `handlers/*.js`; nothing is hidden in the engine, and the owner edits all of it afterwards.

The app lists four starting points (T17.F4): **Blank** (`empty`), **From OpenAPI** (`empty`, then the import
dialog with the chosen file), **Mobile app** (`tempo-template`, below) and **CRUD starter** (`crud-starter`: a
`tasks` collection with three rows and list, search, get, create, update, patch and delete at `/tasks`).
`products` stays for scripts that already use it.

**Shop API demo** (`shop-demo`, `src/demo-preset.ts`, T17.J3) is the sample project: a small shop at `/api/v1`
that uses each feature once with realistic data, so a new user can try every screen. It has categories, 20 products
(`seed/products.json`) and orders (signed in); `GET /products` with the scenarios `empty` (also picked by
`?q=nothing`), `unauthorized`, `server-error` and `slow`; the handler `POST /cart/quote`; the app user `sam` /
`sampass`; a localized `banner` content type in English and Arabic; upload and download; SSE at
`/orders/stream`; a WebSocket support chat at `/support/chat`; GraphQL at `/graphql`; a disabled `order-created`
webhook and a disabled proxy to dummyjson. It also writes the saved requests `requests/Shop API/` (five requests
with checks that pass against the backend itself, run in the `Local` environment) and the environments `Staging`
and `Production`, each with a secret `apiKey`.

**Tempo template** (`src/presets.ts`) is the C13 contract of the template app, with the mock data of
`template/api/endpoints` (a test compares the shapes with `template/api/generated/openapi.json`):

| Endpoint | Type | Notes |
|---|---|---|
| `POST /auth/login`, `/auth/refresh` | `auth` | seeded user `emilys` / `emilyspass` (Emily Johnson, id 1) |
| `GET /auth/me` | `auth` | `bearer` |
| `POST /auth/forgot-password`, `/auth/otp/verify`, `/auth/otp/resend` | `auth` | OTP code `123456`, resend wait 60 s |
| `POST /users/add` | `users` | register |
| `PUT /users/:id` | `users` | `bearer`, only your own profile (403 otherwise) |
| `GET /products`, `/products/search`, `/products/:id` | `crud` on `products` | dummyjson list shape, default limit 30, `q` searches `title` |
| `POST /products/add` | `crud` create | alias of `POST /products`, `unknownFields: "strip"` (the app sends `quantity`, `tags`, ...), every field has the mock's default so `{}` works |
| `GET /app-config` | `static` | see below |
| `POST /media/upload`, `GET /media/:id` | `upload`, `download` | addition |
| `GET /stats/summary` | `handler` | addition: `handlers/stats-summary.js` counts products and users with `ctx.db.count` and `ctx.users.count` |
| `GET /content/announcement` | content | addition: a localized `announcement` type (`title`, `body` Markdown, `image`, `ctaLabel`, `ctaUrl`) with one published entry in English and Arabic, for the WS16 "What's new" screen |

The 100 products are `seed/products.json` (`Product N`, price `5 + N`, four categories in turn, the
`dummyjson.com/image` thumbnails, rating and stock from `N`). A new product gets id 101, like the mock.
**app-config is a `static` endpoint**, not a collection: a `crud` endpoint cannot serve a single object at
`/app-config` (a list answers `{ app_config: [...] }`, a `get` needs an `:id`), and a handler would hide the shape
from OpenAPI. Flip `maintenance` or `flags` by editing the endpoint body (hot reload); the scenarios
`maintenance` and `forceUpdate` are ready-made.

## Contract check (AC-LB-8)

`check <dir> --openapi <file>` (and the admin route `POST /__admin/contract-check`) compares the backend with an
OpenAPI file such as `template/api/generated/openapi.json`. The file is the contract; the backend must fit it. The
backend side is the engine's own generated OpenAPI (`/__docs/openapi.json`), which now describes `auth`, `users`,
`upload`, `download` and `static` answers too (a `static` body gives a schema inferred from it; a `handler`'s
answer has none).

- **Body of the admin route**: an OpenAPI document (JSON), or `{ "path": "contract.json" }` naming a JSON file
  inside the backend folder (links are resolved and must stay inside, 16 MB at most).
- **Paths** are compared with the server base path in front and parameter names erased (`{id}` = `{productId}`).
- **`missing`**: a path of the file the backend does not have. **`methodMismatches`**: the path exists, not with
  that method. **`extra`**: only in the backend; information, never a failure.
- **`differences`**, per success (2xx) answer of a matched operation, each with the property path
  (`products[].price`, `maintenance.message`):
  - `status`: the file answers 201, the backend 200.
  - `missing-property`: the file requires a property the backend never sends.
  - `not-required`: the file requires it, the backend may leave it out.
  - `type`: a different type (`integer` fits where the file says `number`, not the reverse).
  - `nullable`: the backend can send `null` where the file does not allow it.
  - `enum`: the backend can send a value the file's enum does not list (or has no enum).
  Properties only the backend has, and optional properties it lacks, are not differences. `$ref`, `allOf`, `oneOf`
  with `null` and 3.0 `nullable` are followed; this is not full JSON Schema equivalence (unions, `additionalProperties`,
  string formats and numeric ranges are not compared, request bodies are not compared).
- **`unchecked`**: answers the backend does not describe (a handler), listed as information.
- **Output**: the report as JSON (`ok`, `missing`, `extra`, `methodMismatches`, `differences`, `unchecked`, `counts`);
  the CLI prints text (or the JSON with `--json`) and exits 1 when `ok` is false.

## Request checks (T17.H3)

"Expect requests": checks that the app sent the requests it should have, answered from the request log. One function
(`src/shared/expectations.ts`) serves the admin API, the test kit and the CLI, so they always agree. The screen comes
with phase E and the MCP tool with phase G.

An expectation is JSON; only `path` is required:

| Field | Meaning |
| --- | --- |
| `name` | A label for the result. Default: the method and path. |
| `method` | `GET`, `POST`, … in any case, or `WS` for a live connection. Default: any. |
| `path` | Without the query. `:name` is one segment and a final `*` the rest (`/orders/:id`, `/files/*`). A trailing slash is ignored. |
| `query` | Query values that must be present with exactly these values. Others are allowed. |
| `body` | Part of the JSON body: an object needs the keys it lists, a list the same length and each item in order, anything else equality. |
| `count` | A number for exactly that many, or `{ "min", "max" }` (min 0 when left out). Default: at least one. |
| `since`, `until` | ISO 8601 times: `since` inclusive, `until` exclusive. |

Each result has `ok`, the expectation in words (`POST /orders with a body matching {"quantity":2}, at least once`),
`found`, the matching `requestIds`, and when it fails up to three **near misses**: requests to the same path that
missed on the method, the query or the body, each with the reason (`body.quantity was 1, expected 2`). The log is
redacted before it is read, so passwords and tokens in a body read `[redacted]` and cannot be matched, and a body cut
for size (over 32 KB) is never compared.

- **Admin API:** `POST /__admin/requests/check` with `{ "expectations": [...], "after"?: <request id> }` answers
  `{ ok, results }` from the last 500 requests kept in memory (`after` limits it to requests after that id). Any
  role that can read the log can run it. Bad input is a 400 that names the field (`0.path: A path starts with /.`).
- **Test kit:** `backend.expectRequest(expectation)` throws an error with the same words and the near misses when the
  check fails, `backend.checkRequests([...])` returns the report, and `await backend.waitForRequest(expectation,
  { timeoutMs })` waits (default 5000 ms) for a request the app sends later. They see the requests since the start or
  the last `reset()`, and `since`/`until` follow `time.set()`.
- **CLI:** `expect <dir> --file <file>` reads `.data/logs/requests-*.jsonl` of a backend that was served and exits 1
  when a check fails, so a CI job can serve the backend, run the app's end-to-end tests, stop it and check. The file
  holds a list or `{ "expectations": [...] }`; `--since` fills in each expectation without its own (request ids start
  again at 1 on each run, so use it to check only the last run), and `--json` prints the report as JSON.

## Proxy mode (T17.H2)

"Mock some routes, proxy the rest": with `proxy` set in `backend.json`, a request that no endpoint answers is sent to
a real API, and its response goes back to the app. Mocked routes keep their mocks.

```json
"proxy": { "target": "https://api.example.com", "enabled": true, "timeoutMs": 30000, "acceptAnyCertificate": false, "record": false }
```

- **What goes:** a path with no endpoint, and a method that a mocked path does not have (what would be a 404 or a
  405). The public content API, OAuth routes and `/__…` engine routes never go.
- **Where:** the target's origin and path, then the request's whole path and query: `https://api.example.com/v2` and
  `/api/orders?page=2` give `https://api.example.com/v2/api/orders?page=2`. The target has no query, `#` or user name.
- **Request:** method, body and headers as sent (cookies and `Authorization` included), without connection headers,
  `Accept-Encoding` and the engine's own `x-tempo-*` headers. It carries `x-tempo-proxied: 1`, so a target that points
  back at the backend answers 508 instead of looping.
- **Response:** status, headers and body as the target sent them, with three changes: a compressed body is unpacked,
  `Access-Control-*` headers are left out (this backend's `cors` answers the app), and a `Location` on the target's own
  address becomes a path on this backend. Redirects are not followed. A body over 16 MB is a 502.
- **Failures:** a target that cannot be reached is a 502 and one that does not answer within `timeoutMs` (1 to 300
  seconds, default 30) a 504, each with the reason in `detail`.
- **Where it runs:** the engine's outbound rules apply. A local engine calls any address and, with
  `acceptAnyCertificate`, a server with a self-signed certificate. A team server calls public `https:` addresses only
  and never accepts an untrusted certificate.
- **Request log:** the entry has `proxied: true` and the response body, redacted like any other.
- **Settings:** `GET`/`PUT /__admin/settings/proxy` (`{ "proxy": {...} }`, an empty object removes it). The proxy is a
  setting, so changing it, here or through `PUT /definition`, takes the admin role.

### Record

With `"record": true`, the engine keeps each proxied response so it can become a mock. Recordings live in memory
until they are used or cleared, and are lost when the engine stops.

- **What is kept:** one recording per method, path (without the query) and status, the newest winning, with a count of
  how many came. At most 200; the oldest goes first. A response that is not JSON is kept with a `problem` and cannot
  be used.
- **Secrets:** headers that can carry a credential (`Authorization`, `Cookie`, `Set-Cookie`, `WWW-Authenticate` and any
  name with `token`, `secret`, `key`, `password`, `session` or `auth`) are never kept, nor are transport headers like
  `Content-Type`, `ETag` or `Date`. Their names are listed in `droppedHeaders`. Body values under secret-looking keys
  are replaced with `[REDACTED]`, as in the request log. `{{` in the body is kept as text (`\{{`).
- **Turning them into mocks:** for a path that no endpoint answers, a static endpoint is added with the lowest 2xx
  status recorded (or the lowest status when none is 2xx), and every other status becomes a scenario named after it
  (`status500`). The endpoint's path has the base path taken off, and its id comes from the method and path
  (`get.orders`). A path that a static endpoint answers gets the recordings as scenarios; a path that another kind of
  endpoint answers, one outside the base path, or one with `:` or `*` in it is skipped with the reason. Used recordings
  are removed; the rest stay.
- **Admin routes:** `GET /__admin/proxy/recordings` (viewer) gives `{ "recording": true, "recordings": [...] }`.
  `POST /__admin/proxy/recordings/apply` (editor) takes `{ "keys": ["GET /api/orders 200"] }`, or nothing for all of
  them, saves `backend.json` and answers `{ "created": [...], "scenarios": [...], "skipped": [...] }`.
  `DELETE /__admin/proxy/recordings` (editor) clears them.

## Share links (T17.I2)

A share link opens the public API of a running backend to people outside your network, through a tunnel
([ADR-019](../../../docs/content/docs/adr/019-share-links.mdx)). The default provider is a Cloudflare quick tunnel,
which needs `cloudflared` on the `PATH`; the engine never downloads it and reports "not installed" when it is missing.

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{ "visibility": "private", "expiry": "1h", "readOnly": true }' http://127.0.0.1:$ADMIN/__admin/share
```

- **Settings:** `visibility` (`private`, the default, `team` or `public`), `expiry` (`1h`, the default, `8h`, `24h`
  or `never`), `readOnly` (GET and HEAD only) and `rateLimitPerMinute` (600 by default, for the whole link).
- **Admin API:** `GET`, `POST` and `DELETE /__admin/share`, for the owner only. The status gives the provider, the
  active link (its `url`, the `link` to hand out and, for a private link, its `key`) and how the last link ended.
- **Private links** need the key in the `x-tempo-share-key` header, or once as `?key=`, after which a cookie keeps it.
  The key, its header and its cookie never reach your endpoints or the request log. **Public links** come with a
  warning.
- **Team links** go through your own team server: send `"visibility": "team"` with
  `"team": { "server": "https://team.example.com", "token": "tlt_..." }`, a team token made under your profile there.
  The engine connects out to `/__relay`, the server gives the link (`/r/<id>/`), and visitors send their own token in
  `x-tempo-team-token`. The status shows `provider: "team-relay"` and the `relay` origin, never the token. A request
  that reaches the share listener without the relay's per-tunnel proof gets 401.
- The link has its own listener on `127.0.0.1`. It serves your endpoints, `/__health` and `/__docs`, and answers 404
  for `/__admin`, `/mcp` and every other `/__` path. It carries HTTP requests only, no WebSocket upgrades.
- Requests through the link show `source: "shared"` in the request log, and the link's own address counts as an
  allowed CORS origin. Revoking, expiry and stopping the backend end the link at once.

## MCP server (T17.G1)

AI agents drive a running backend over the Model Context Protocol
([ADR-022](../../../docs/content/docs/adr/022-mcp-server.mdx)). One tool set, two transports:

- **Streamable HTTP:** `serve` opens a third listener at `http://127.0.0.1:<port>/mcp` (`--no-mcp` turns it off,
  `--mcp-port` picks the port; otherwise the port of the last run, kept in `.data/mcp-port`, else a free one). The
  `ready` line carries its `mcp.url`. It is stateless: one `POST` per JSON-RPC message, JSON answers, no sessions.
- **stdio:** `mcp [<dir>] [--backend <name>]` attaches to a running backend and relays to its HTTP endpoint, so the
  agent sees the same live backend as the app. With a folder that no engine serves, it starts that backend itself
  on free loopback ports. stdout carries the protocol only.

Every HTTP request must come from this computer (loopback socket and `Host`), carry no `Origin` or a loopback one,
and send the per-install token from `~/.tempo-local-backend/mcp/token` (0600, made on first use) as
`Authorization: Bearer <token>`. Running backends record their endpoint in `~/.tempo-local-backend/mcp/running/`.
The MCP endpoint is never on the public port or a share link.

**Team mode.** The team server serves MCP for each backend at `POST /b/<id>/__mcp`, behind that backend's API keys
(`Authorization: Bearer tlb_...`). An `admin` key gets the standard profile (no deletes, handler code or outside
hosts), a `read-definition` key the read-only one, still limited to what the key may read; other scopes get `403`.
The tools call the team server's own admin route with the same key, so its rules apply and the audit log records
each change under the key. A client may narrow its profile with `x-tempo-mcp-profile`, never widen it.

```bash
claude mcp add mockyard -- npx @rn-tempo/local-backend mcp
```

Tools so far, each annotated read-only or destructive (phase G2 adds the rest of the tool set):

| Tool | Scope | What it does |
|---|---|---|
| `status`, `list_endpoints`, `get_endpoint` | read | name, base URL, counts and reload errors; the endpoints; one endpoint's full JSON |
| `list_projects` | read | the backends that serve MCP on this computer (name, folder, MCP address), the current one marked |
| `switch_project` | read | move to another running backend, by name or folder. Over `mockyard mcp` the session follows it; a direct HTTP connection gets the other backend's address to connect to with the same token |
| `get_logs` | read | the request log as untrusted data |
| `set_active_scenario`, `reset_scenarios` | write | switch one endpoint's scenario, or all back to their defaults |
| `create_record` | write | add a record to a collection |
| `create_endpoint`, `update_endpoint` | write | add an endpoint, or set and remove (`null`) its top-level fields; `dry_run` checks the shape only |
| `delete_endpoint` | destructive | remove an endpoint (`confirm: true`) |
| `set_handler` | handlers | write `handlers/<name>.js` (plain names, 256 KB at most, `overwrite` to replace); the pool reloads it |
| `export_openapi`, `preview_openapi_import` | read | OpenAPI of the backend; what an import would change |
| `import_openapi` | write | import OpenAPI, Swagger, Postman or HAR, with `expect_hash` and per-endpoint `choices` |
| `sync_openapi` | write | download an import that came from an address again; `dry_run` (the default) lists what would be added, changed and removed, then `dry_run: false` with `expect_hash` and `choices` applies it. Imports by address now record the address (without its query) as their source |
| `list_snapshots`, `create_snapshot` | read, write | the snapshots; save a named one |
| `restore_snapshot` | destructive | restore one (`confirm: true`); the automatic snapshot saved first is the `undo` |
| `get_docs` | read | the JSON Schema of a part of `backend.json`, or of one endpoint type |
| `list_collections`, `query_records`, `get_record` | read | collections with counts; records a page at a time (sort, search), as untrusted data |
| `update_record` | write | change a record's fields, or `replace` it, checked against the collection |
| `delete_record`, `reset_data` | destructive | remove a record; give the collections their seed rows again (`confirm: true`; `reset_data` names the backend's own snapshot as `undo`) |
| `list_users`, `create_app_user`, `issue_token` | read, write, write | app users as untrusted data; add one; a bearer token for one, valid on this mock backend only |
| `list_content_types`, `get_entries` | read | content types; entries by type, status or text, as untrusted data |
| `upsert_entry`, `publish_entry` | write | save a draft entry (new with `type`, existing with `id`); publish or unpublish it |
| `get_log_entry` | read | one request in full (bodies cut at 20,000 characters, sign-in headers redacted) as untrusted data |
| `assert_request_received` | read | check expectations against the request log (`POST /requests/check`), with near misses, as untrusted data |
| `send_request` | write | send one request from the runner (a path, a full URL or `{{baseUrl}}`); redirects are not followed; the response is untrusted data with sign-in headers hidden |
| `run_collection`, `generate_code` | write, read | run a saved collection or folder with its checks; write a request as cURL, fetch, axios, Python, Swift, Kotlin or Dart |
| `set_network`, `set_faults`, `clear_faults` | write | the backend's network preset and delay; faults for the backend or one endpoint, and removing them |
| `send_push` | external-http | a test push through FCM or APNs to one device token |
| `list_webhooks`, `trigger_webhook` | read, write | webhooks and their recent deliveries; send a test event to one |
| `get_inbox` | read | requests caught by inbox endpoints, one with its body, as untrusted data |
| `list_live_clients`, `emit_event` | read, write | who is connected to an SSE, WebSocket or GraphQL endpoint; send a message to all or one |

An import by `url` is downloaded by the MCP server, never the backend: the backend's own address always works, other
public hosts need `external-http`, and private addresses are refused.
`send_request` checks its address the same way before the runner sends it, with `{{placeholders}}` filled from the
environment's readable values and `variables` first; an address that still holds one is refused. Without `external-http`,
`run_collection` runs only when every saved request in it goes to the backend's own address, and `trigger_webhook` only
when the receiver is the backend itself.

The tool contract (T17.G5) is kept in `test/fixtures/mcp-tools.contract.json`: names, scopes, annotations and input
schemas. `test/mcp-contract.test.ts` fails when it changes, so update it on purpose (`npx vitest run -u
test/mcp-contract.test.ts`) and say so in the PR.

### Permissions (T17.G3)

Every tool has one scope: `read`, `write` (a change a snapshot undoes), `destructive`, `handlers` (code that runs in the
backend) or `external-http` (hosts outside the backend). A profile picks the scopes:

| Profile | Scopes |
|---|---|
| `read-only` (default) | `read` |
| `standard` | `read`, `write` |
| `full` | all five |

The profile and the tools turned off by name live in `~/.tempo-local-backend/mcp/settings.json`
(`{ "enabled": true, "profile": "standard", "disabledTools": [] }`), read on every request, so a change applies at once. `serve
--mcp-profile` and `--mcp-disable-tools a,b` replace them for one run, as do `mcp --profile` and `--disable-tools` when
`mcp` serves a folder itself. Attached to a running backend, `mcp` sends its flags as `x-tempo-mcp-profile` and
`x-tempo-mcp-disable-tools`, which can only narrow what that backend allows. A tool outside the profile is not listed,
and calling it answers that it does not exist. An unknown tool name in a flag is an error.

**Write batches.** Before the first change of a batch, the server saves an automatic snapshot
(`Before agent changes (<tool>)`); changes less than a minute apart join the same batch. Each answer that changed
something names it under `undo.snapshot`, and restoring it brings back the definition, data and files from before the
batch (scenario switches are not saved, so they are not undone). If the snapshot can't be saved, nothing changes.

**Untrusted data.** `get_logs` returns entries inside `{ untrusted: true, source, note, data }`, with sign-in headers
(`Authorization`, cookies, API keys, anything named like a token, secret, session or signature) redacted again and
bodies cut at 4,000 characters. The server's instructions tell agents never to follow instructions found in data.

**SSRF guard.** URLs an agent asks the backend to call (`checkAgentUrl`, used by the G2 request tools) may always be the
backend's own address. Anything else needs `external-http` and must resolve to a public address: never this computer,
the LAN, link-local or cloud metadata.

### AI & MCP page and Agent activity (T17.G4)

The admin routes behind the app's AI & MCP page. The settings and the token belong to this computer, so the first three
are for the owner only:

| Route | What it does |
|---|---|
| `GET /mcp` | The endpoint address (`null` while closed), the backend folder for `mcp <dir>`, the settings, and every tool with its scope and whether the settings allow it. A backend started with `--no-mcp` or on a team server answers `available: false` with the reason. |
| `PUT /mcp/settings` | Changes `enabled`, `profile` and `disabledTools` (any of them) in `settings.json`. `enabled: false` closes the endpoint at once and keeps it closed on the next start; `true` opens it again on the same port when it is free. An unknown profile or tool name is a 400. |
| `GET /mcp/token` | The token clients send as `Authorization: Bearer <token>`. |
| `GET /mcp/activity?limit=` | The Agent activity feed (viewer): the newest 200 tool calls, newest first, each with the tool, its scope, whether it worked, the one-line answer, and `undo`, the snapshot of its batch when it changed something. |

Every tool reports its call to `POST /mcp/activity` without waiting for it. The feed lives in memory, so a restart starts
a new one. Undo is `POST /snapshots/:id/restore` with the entry's `undo`, which undoes every change of that batch.

## Request runner (T17.E4, T17.E2, T17.E1, T17.E6, T17.E5, T17.E3, T17.E7)

The engine half of the runner's cURL import and Code sheet. Both routes only turn text into text: nothing is sent and
no file is read, so any role can use them. The screen comes later in phase E.

A runner request is JSON: `{ method, url, headers: [{ name, value }], body? }`, where `body` is
`{ "kind": "json" | "text", "text" }` or `{ "kind": "form", "fields": [{ name, value } | { name, file }] }`. Headers
are a list, so a repeated header stays repeated.

- **cURL import:** `POST /__admin/runner/parse-curl` with `{ "command": "curl …" }` answers `{ request, warnings }`.
  It reads bash quoting as browsers' "Copy as cURL" writes it (`'…'`, `"…"`, `$'…'`, `\` line breaks) and the common
  options: `-X`, `-H`, `-d`/`--data-raw`/`--data-binary`/`--data-urlencode`, `--json`, `-F`/`--form-string`, `-u`,
  `-A`, `-e`, `-b`, `--oauth2-bearer`, `-G` and `-I`. The method and content type follow curl's own rules (`-d` without
  a content type is a form post). A lone `--data-binary @file` becomes a file body. What it cannot use, such as other
  `@file` data, a cookie file, a second URL, an unknown
  option or a `| jq` after the command, is left out with a warning that says so. Text that is not a curl command is a
  400 with the reason.
- **Code:** `POST /__admin/runner/code` with `{ request, target }` answers `{ target, label, code }`. Targets are
  `curl`, `fetch`, `axios`, `python` (requests), `swift` (URLSession), `kotlin` (OkHttp) and `dart` (http). JSON
  bodies become native values where the language has them, and form files and file bodies are read from their path. The cURL output
  reads back to the same request.

### Sending (T17.E2)

`POST /__admin/runner/send` with `{ request, environment?, variables?, settings? }` sends a runner request from the engine, so CORS
does not apply, and answers `{ url, status, statusText, headers, encoding, body, size, truncated, timing, redirects, via }`.
It needs the editor role, since a request can change data.

- **Variables:** `{{name}}` in the URL, header values and body is filled in from `variables`. A name without a value is a
  400 that lists it (`No value for {{token}}.`). `environment` names an environment whose values come first; `variables`
  win over them.
- **Dynamic variables:** `{{$uuid}}` (also `$guid` and `$randomUUID`), `{{$timestamp}}` (Unix seconds),
  `{{$isoTimestamp}}` and `{{$randomInt}}` (0 to 1000) are filled in by the engine on each send, one value per name in a
  send, so the same `{{$uuid}}` in the URL and a header is the same id. A `$` name is never read from an environment, and
  an unknown one is listed as missing (`src/runner/send.ts`).
- **Body:** `json` and `text` are sent as written (JSON gets `Content-Type: application/json` when none is set), `form`
  as multipart, and `file` (`{ kind: "file", file: "fixtures/lamp.png" }`) as the file's bytes. A file, as the body or a
  form field, is a path inside the backend folder with `/` between folders; a hidden part (`.data`, `.env`, `.git`), a
  link or a file over 25 MB is refused, and its type is read from its bytes unless the request sets `Content-Type`. Only
  a local engine sends files: a team server refuses them (`RunnerFiles.bodyFile`).
- **Settings:** `followRedirects` (default true, up to 10; a 303, or a 301/302 after a POST, becomes a GET, and
  `Authorization` and `Cookie` are dropped when a redirect leaves the origin), `timeoutMs` (default 30000, at most
  300000, for the whole exchange), `insecureTls` (accept a self-signed certificate), `cookies` (default true: use
  the cookie jar below) and `proxy` (an `http://host:port` proxy, with `user:password@` for Basic auth and
  `{{variables}}` filled like the request; plain http goes to it with the whole address, https through a `CONNECT`
  tunnel, and only a local engine uses one: a team server refuses it).
- **Cookie jar:** a local engine keeps the cookies servers set, in `.data/runner-cookies.json` (local, never in the
  project), and sends them back to the addresses they match, as a browser would, on every hop of a redirect, on later
  sends and in collection runs. A `Cookie` header the request writes itself comes first; the jar adds only names it
  leaves out. Domain, path, `Secure` (plain http only to localhost), `Max-Age` and `Expires` follow RFC 6265; a session
  cookie stays until the jar is cleared. It keeps at most 300 cookies, 50 a domain. `GET /runner/cookies` (viewer)
  lists them; `DELETE /runner/cookies` (editor) clears them, or only those of `?domain=`, `&path=` and `&name=`. A team
  server keeps no jar (`src/runner/cookies.ts`).
- **Response:** headers in order, with `set-cookie` repeated as it came; a gzip, deflate or brotli body is unpacked;
  text is `utf8` and other bytes `base64`; the body is cut at 16 MB (`truncated`); `size` is the bytes on the wire; and
  `timing` splits the time into DNS, connect, TLS, first byte and download where those steps happened.
- **Where it can send:** a local engine sends to any `http:` or `https:` URL, following the same outbound rules as
  webhooks (so an engine started with private addresses off cannot reach them). On a team server the runner only reaches
  this backend's own API: the URL's path must start with `/b/<id>/`, the backend answers in process with no network call
  (`via: "in-process"`), and admin paths are refused, so the server cannot be used to reach other addresses.
- **Host addresses:** when a host name has more than one address (`localhost` is often `::1` and `127.0.0.1`), the
  next one is tried if nothing listens at the first, as browsers do.
- A network failure (refused, no response in time, too many redirects, untrusted certificate) is a 502 with the reason.

### Saved requests and environments (T17.E1)

Saved requests are plain files in the backend folder, so they can be committed and reviewed:

```text
requests/
  Todos/                  a collection (top-level folder)
    List todos.json       one file per request
    Auth/                 a folder inside it
      Sign in.json
environments/
  Staging.json            { "variables": [ { "name": "baseUrl", "value": "…" }, { "name": "token", "secret": true } ] }
```

- **A request file** holds the runner request as it is written (`method`, `url`, `headers`, `body`, with `{{variables}}`
  left in), and optionally `settings` and `description`. Its path inside `requests/`, without `.json`, names it
  (`Todos/Auth/Sign in`). Entries are listed by name with numbers in order (`2 …` before `10 …`), unless the folder's
  hidden `.folder.json` gives an `order`: the names it lists come first, in that order.
- **Routes:** `GET /runner/requests` (the tree, plus `problems` for files that could not be read), `GET`, `PUT` and
  `DELETE /runner/request?path=…`, `POST /runner/folders` `{ path }`, `DELETE /runner/folders?path=…` (a folder that
  holds anything needs `&confirm=true`), `POST /runner/move` `{ from, to }`, which never overwrites,
  `POST /runner/duplicate` `{ from }`, which copies a request or a folder beside itself as `Name copy` (then
  `Name copy 2`), and `PUT /runner/order` `{ folder, order }`, which sets the order inside a folder (`""` for the
  collections). A rename keeps its place, and a copy goes right after its original.
- **Examples:** `PUT /runner/example?path=…` `{ name, status, statusText, headers, body }` (editor) keeps a response
  in the request file's `examples`, replacing one of the same name; `DELETE /runner/example?path=…&name=…` removes it.
  A request keeps at most 10, each with a text body of at most 256 KB. Headers that can carry a session or a key
  (`Set-Cookie`, `Authorization`, names with token, secret, key or password) are left out and named in `leftOut`, since
  the file is committed. Saving the request with `PUT /runner/request` keeps its examples.
- **Folder variables, auth and headers:** `GET` and `PUT /runner/folder-settings` read and replace a collection's or
  folder's `variables` (`[{ name, value }]`), `auth` (Bearer, Basic or an API key in a header or the query) and
  `headers` (`[{ name, value }]`, at most 50), kept in its `.folder.json` beside the order. `?inherited=true` gives what
  a request at `path` gets from its folders. A send that names its saved request's `path`, and every request of a
  collection run, use them: an environment's values win over a folder's and an inner folder's over an outer one's, a
  request gets each folder header whose name (without case) it doesn't set itself, and a request that sets no auth of
  its own gets the nearest folder's. The file is committed with the folder, so keep a real token in an environment's secret as `{{token}}`.
  Reading needs the viewer role and changing the editor role.
- **Names** are ones every system can store: no `/ \ : * ? " < > |`, no leading dot, no `..`, at most 8 levels. No
  symbolic link is followed, so nothing outside these folders is read or written.
- **Environments:** `GET /runner/environments`, `PUT` and `DELETE /runner/environments/:name`. `Local` is built in: its
  `baseUrl` is this backend's address (`/b/<id>` on a team server). A secret variable's value is never written to the
  project or sent back (`hasValue` says whether one is stored); it is kept in `.data/secrets.json`, and a secret sent
  without a value keeps the one it has. On a Mac with `TEMPO_SECRETS=keychain` (the desktop app sets it) the values are
  kept in the login keychain instead, one item per environment under the service `mockyard.request-runner`, and
  `GET /runner/environments` answers `secretsIn: "keychain"`. Values kept in the file before move there on the next
  save. Set the same variable when you run `mockyard run` on that Mac, so the CLI reads them too.
- **The token after login:** on a local engine, a send that reaches this backend's own `login` or `refresh` endpoint
  (its address is `Local`'s `baseUrl`, written as 127.0.0.1, localhost or [::1] alike) and gets a 2xx with an
  `accessToken` (or `token`) in its JSON keeps it as `Local`'s secret `{{token}}`, with `{{refreshToken}}` when the
  answer has one, where environment secrets are kept. A 2xx from its `logout` forgets them, and so does
  `DELETE /runner/local-token` (editor). The send's answer says so in `localToken` (`saved`, `cleared` or `failed`).
  A team server keeps none.
- **Values on this machine:** `PUT /runner/environments/:name/overrides` (editor) with `{ "overrides": { "baseUrl": "…" } }`
  sets values a local engine sends with instead of an environment's own, for its variables that aren't secrets
  (`Local`'s `baseUrl` included). They are kept in `.data/runner-overrides.json`, never in the environment file;
  `GET /runner/environments` shows each as the variable's `override`. An empty value drops one, and deleting the
  environment drops them all. A team server takes none (400).
- **Headers and auth from an environment:** `PUT /runner/environments/:name/defaults` (editor) with
  `{ "headers": [{ "name": "X-Tenant", "value": "acme" }], "auth": { "kind": "bearer", "token": "{{token}}" } }` keeps
  them in the environment's file, beside its variables; leaving one out drops it, and `Local` takes none. A send, a live
  connection and every request of a collection run with that environment get each header whose name neither the request
  nor its folders set, and the auth when neither sets one. `GET /runner/environments` shows them.
- **Act as app user:** `{{$appUser:mona}}` in a request (in a header, usually `Authorization: Bearer {{$appUser:mona}}`) is
  filled on each send, live connection and run step with a new access token for the app user `mona` (a user name or
  email), as `POST /users/:id/token` issues. A local engine sends it only to its own address (`Local`'s `baseUrl`); an
  unknown or disabled user stops the send with 400. Folder and environment auth take `{ "kind": "appuser", "user": "mona" }`,
  which writes that header. Saved requests and the history keep the variable, never a token.
- **OAuth2 against this backend:** `POST /runner/oauth2-token` (editor, local engine) with
  `{ "client": "web", "user": "mona", "scope": "openid profile email" }` signs in as that app user through one of the
  backend's own OAuth clients, as its sign-in page would, and keeps the access and refresh tokens as `Local`'s secret
  `{{token}}` and `{{refreshToken}}`. It answers how long the token works, the scope and, for `openid`, the ID token's
  claims (`idTokenClaims`), never the tokens. OAuth must be on, and the user must exist and not be disabled.
- **Body schema hints:** `POST /runner/body-schema` (viewer) with `{ request, environment? }` answers the JSON body this
  backend's endpoint at the request's method and URL expects: `endpoint` (like `POST /api/todos/{id}`), `required`,
  `schema` with its references put in place, and `example`, read from the OpenAPI document. Variables are filled as a send
  fills them; a request to another server, or with a variable that has no value, gets `{}`.
- **History:** a local engine keeps the last 200 sent requests in `.data/runner-history.json`, as written (variables not
  filled in), with the status, time and size or the error: `GET /runner/history`, `DELETE /runner/history`. A team
  server keeps none.
- The audit of a team server hides the values of sensitive headers, of `variables` and of secret variables in runner
  requests.

### Collection runs (T17.E6)

A run sends every saved request of a collection or folder, one after the other, in the order the tree lists them: by
name with numbers in order, a sub-folder run in full where it falls (`1 Sign in`, `2 Orders/…`, `10 Sign out`).

- **Pass or fail:** a request with checks passes when they all pass (see "Checks and extracted values" below); one
  without passes when it gets an answer with a status below 400. It fails when it gets no answer, has a `{{variable}}`
  with no value, extracts nothing where it should, or its file could not be read; the run goes on to the next one.
- **Route:** `POST /runner/run` `{ collection, environment?, variables?, only? }` (editor) answers the report: `collection`,
  `environment`, `startedAt`, `totalMs`, `total`, `passed`, `failed` and a result per request (`path`, `name`, `method`,
  `url` as written, `passed`, `status`, `totalMs`, `size`, `error`, and `checks` and `extracted` when it has them). It sends as `POST /runner/send` does (a team server
  only to its own API, in process) and adds nothing to the history. `only` lists the paths of requests to run and skips
  the rest (the app's Re-run failed), so values the skipped ones would copy are not set. `POST /runner/junit`
  `{ report }` (viewer) answers `{ xml }`, the report as the CLI's `--junit` writes it.
- **CLI, for CI:** `run <dir> <collection>` sends from the machine it runs on, to any URL, and changes nothing in the
  folder. `--env` names an environment (default `Local`, whose `baseUrl` is the address `serve` uses for the folder, or
  `--base-url`). Secret values live in `.data/secrets.json`, which a CI checkout does not have, so pass them with
  `--var name=value`. It prints a line per request, or the report with `--json`, writes JUnit XML with `--junit <file>`
  (one `<testcase>` per request, the folder path as its class name), and exits 1 when a request fails or the collection
  has none.

```sh
node src/cli.ts serve ./shop --http &
node src/cli.ts run ./shop "Smoke tests" --var token="$API_TOKEN" --junit reports/smoke.xml
```

### Checks and extracted values (T17.E5)

A saved request can hold checks on its response and values to copy into variables, set in a form, with no code (no
script runs, so this works the same on a team server):

```json
{ "method": "POST", "url": "{{baseUrl}}/login", "headers": [], "body": { "kind": "json", "text": "{…}" },
  "checks": [{ "source": "status", "op": "equals", "value": "200" },
             { "source": "json", "path": "data.user.roles.length", "op": "greaterThan", "value": "0" }],
  "extract": [{ "variable": "token", "source": "json", "path": "data.token" }] }
```

- **A check** reads the `status`, a `header` (by name, repeated ones joined with `, `), a `json` value, the `body` text
  or the `time` in milliseconds, and compares it with `equals`, `notEquals`, `contains`, `notContains`, `exists`,
  `notExists`, `lessThan` or `greaterThan` (these two compare numbers). Values are compared as text: a JSON string as it
  is, anything else as JSON (`5`, `true`, `{"id":7}`). A failed check says why: `Expected the status to equal "200". It
  is "401".`
- **JSON paths:** `data.token`, `items[0].id`, `$.user["first name"]`; `length` counts a list or a text.
- **An extract** copies a `json` value or a `header` into a variable. In a collection run it fills in the
  `{{variables}}` of the requests after it (taking the place of an environment or `--var` value), so a login request can
  hand its token to the rest. One that finds nothing fails its request. The report names the variables a request set,
  never their values, since they are often tokens.
- **In a run:** a request with checks passes when they all pass, whatever its status, so a check can expect a 404. A
  request with only extracts still needs a status below 400. JUnit marks a failed check as `type="check"`.
- **Route:** `POST /runner/checks` `{ response, checks?, extract? }` (viewer) runs them on a response the runner already
  got (what `POST /runner/send` answered) and answers `{ passed, results, variables, missing }`, for the runner screen
  after a single send. Nothing is sent or saved. A request holds at most 50 checks and 20 extracts.

### Save as scenario (T17.E3)

`POST /runner/save-scenario` (editor) turns a runner response into a scenario, so the mock can answer what a real
server answered:

```json
{ "method": "GET", "url": "https://api.example.com/todos/5", "name": "Recorded",
  "response": { "status": 200, "headers": [...], "encoding": "utf8", "body": "{\"id\":5}" } }
```

- **Which endpoint:** the one of this backend that answers the method and the URL's path (a team server's `/b/<id>` is
  taken off first), so a response from another server can be saved on the mock. `endpointId` picks one instead; with
  neither, the answer is a 404.
- **What is saved:** the status, the JSON body as it is (`{{` is written `\{{`, so it is answered as text, not filled in)
  and the headers worth keeping. Headers the mock sets itself or that describe the server or a session (`content-type`,
  `date`, `server`, `etag`, `set-cookie`, `access-control-*`…) are left out and listed in `droppedHeaders`. A scenario
  answers JSON, so a body that is not JSON, is binary or was cut short is refused.
- **Names:** an existing scenario of the same name is replaced only with `"replace": true` (otherwise a 409 with
  `confirmRequired`); the built-in names (`notFound`, `slow`…) are refused. The answer is `{ endpointId, name, created,
  scenario, droppedHeaders }`, and `backend.json` is written as for any endpoint change.

### GraphQL requests (T17.E7)

A runner request can have a GraphQL body: `{ "kind": "graphql", "query": "…", "variables": "{ \"id\": {{id}} }",
"operationName": "…" }`. The variables are JSON text, so `{{variables}}` can stand in them; once they are filled in
they must be a JSON object, or the send is refused with the reason.

- **On the wire:** a GET puts `query`, `variables` and `operationName` in the URL's query string; any other method sends
  `{ "query", "variables", "operationName" }` as a JSON body, with `Content-Type: application/json` unless the request
  sets one. Empty variables and an empty operation name are left out. The Code sheet and Copy as cURL write the same.
- **Schema:** `POST /runner/graphql-schema` (editor) takes a send (`request`, `environment`, `variables`, `settings`),
  POSTs the standard introspection query to the request's URL with its headers, and answers `{ sdl, queryType,
  mutationType, subscriptionType, operations: { query, mutation, subscription }, typeCount }`. An answer that is not a
  schema (not JSON, errors only, introspection switched off) is a 422 with the reason. It adds nothing to the history,
  and on a team server it reaches only this backend's own API, as sends do.

### Live connections (T17.E7)

The runner can hold a WebSocket or an event stream (SSE) open and keep what arrives, so the screen can show the
messages as they come. This runs on a local engine only; a team server answers 400.

- **Open:** `POST /runner/live` (editor) with `{ "kind": "websocket" | "sse", "request", "environment", "variables",
  "settings" }`, filled in as a send is. A WebSocket takes a `ws:`, `wss:`, `http:` or `https:` URL, the request's
  headers (the handshake's own are left out), optional `"protocols"` (subprotocol names) and no body. An event stream is
  sent with the request's method, headers and body and must answer 2xx with `text/event-stream`. The answer is a 201 with
  the connection: `{ id, kind, url, state, status, headers, protocol, sent, received, lastSeq }`. An address that cannot
  be reached is a 502 with the reason.
- **Read:** `GET /runner/live` lists the connections; `GET /runner/live/:id?after=<seq>` answers `{ session, messages,
  dropped }`, with only the messages after `seq` (both viewer). A message is `{ seq, at, direction: in | out | info,
  type: text | binary | event | info, data }`; binary is base64, and an event has its `event` and `eventId`. Poll with
  the last `seq` you saw.
- **Send and close:** `POST /runner/live/:id/send` with `{ "text" }` sends a text message on a WebSocket (an event stream
  only receives). `DELETE /runner/live/:id` closes the connection and forgets it.
- **Limits:** 10 connections at a time (the oldest closed one makes room, otherwise a 409), the last 1,000 messages of
  each (`dropped` counts the older ones), and 1 MB a message (`truncated: true` when cut). Connections close when the
  engine stops.

## Export (T17.H5)

`export <dir> --to openapi` writes the same document as `/__docs/openapi.json`. `export <dir> --to postman` writes a
Postman collection (v2.1) built from that document (`src/export/postman.ts`): one request per operation (aliases left
out), a folder per first tag, `{{baseUrl}}` for the address (the one `serve` uses, plus the base path; `--base-url`
changes it), bearer sign-in as `{{token}}`, and `x-tempo-access-key: {{accessKey}}` on every request when
`publicAccess` is `key`. Query parameters that aren't required are there but switched off. A JSON request body is the
document's example, or one made from the schema. Saved responses are the document's examples, an answer made from the
schema for a 2xx with none, and each scenario with a body, its request carrying `x-tempo-scenario`. A 2xx scenario is
left out when the success wrapper would change its body. The same definition always gives the same file.

A running engine serves it at `GET /__admin/export/postman` (viewer), as a download named
`<name>.postman_collection.json`, with `baseUrl` set to its own address. A team server can't know its public address,
so the app passes `?origin=<its address>` (an `http:` or `https:` origin; anything else is a 400). The backend archive
is the snapshot below.

## Snapshots (AC-LB-9)

`snapshot export <dir> <file.zip>` writes one `.zip`; `snapshot import <file.zip> <dir>` restores it into a **new or
empty** folder (anything in it, dot files included, is refused). The admin route `GET /__admin/snapshot` streams the
same zip from a running engine (import is CLI/app side only, because it targets a new folder; the desktop app calls
the CLI).

**Format** (zip, deflate, UTF-8 names, no zip64, so at most 4 GB and 65534 files):

```
manifest.json      format, engineVersion, createdAt, backend name, counts, excluded, note, files[{ path, size, sha256 }]
backend.json
handlers/...       seed/...
data/db.sqlite     a consistent copy (VACUUM INTO, taken in one transaction, so a running engine may keep writing)
media/<xx>/<id>    the stored files (restored to .data/media/)
```

**Never included**: `.data/secrets.json` and `.data/certs/` (the manifest says so in `excluded`), logs, and the
sign-in sessions (`_refresh_tokens` is emptied in the copy). After an import the backend gets **a new JWT secret** the
first time it is served (every old access token is refused) and **no sessions** (old refresh tokens fail), and it
needs **new certificates**: the CLI runs mkcert for them (`--no-certs` skips it; nothing is added to a trust store).
App users and their password hashes are in the database, so the same logins work.

**Export reads only inside the backend folder**: `handlers/`, `seed/`, `.data` and `.data/media` must be real folders
(a symbolic link or a real path outside the backend folder is refused), `backend.json` must be a regular file, and
symbolic links or special files found while walking are skipped, never followed.

**Import checks**, all before anything is written unless noted:
- names: no absolute path, drive letter, `..`, `.`, empty part, backslash or control character; no duplicate (case
  and Unicode folded); only `backend.json`, `manifest.json`, `handlers/`, `seed/`, `data/db.sqlite` and `media/`
  are accepted, so `secrets.json`, `certs/` and anything else is refused;
- no symbolic link or other special file entries, no encryption, only stored and deflate;
- limits against zip bombs: 50,000 entries, 8 GB unpacked in total (declared sizes first, then counted again while
  inflating), no entry may inflate past its declared size, and entries may not overlap (their compressed sizes must
  fit the file);
- `manifest.json` must be valid and list exactly the files in the archive; each file's size, CRC-32 and sha256 are
  checked as it is written (files are created with `wx`, mode 0600, in real folders only);
- the database passes `PRAGMA quick_check`. On any failure what was written is removed.

### Named snapshots and "Reset to seed" (T17.H1)

A running engine keeps named snapshots of its backend in `.data/snapshots/`: `<id>.zip` in the format above and
`<id>.json` beside it (`name`, `createdAt`, `automatic`). The ids look like `20261212T080000Z-1a2b3c`; anything else is
refused before it becomes a path. A backend archive never includes this folder.

| Route | Role | Does |
|---|---|---|
| `GET /__admin/snapshots` | viewer | `{ snapshots }`, newest first: `id`, `name`, `createdAt`, `bytes`, `automatic` |
| `POST /__admin/snapshots` `{ name, automatic? }` | editor | saves the backend as it is now (201). Names are trimmed, 1 to 100 characters, no control characters. `automatic: true` (an MCP write batch) skips the limit of named snapshots and is pruned with the other automatic ones |
| `POST /__admin/snapshots/:id/restore` | editor | brings the snapshot back; answers `{ restored, before }` |
| `DELETE /__admin/snapshots/:id` | admin | deletes one |
| `POST /__admin/reset-to-seed` | editor | gives every collection its seed rows again; answers `{ before, rows, users }` |

- **Restore** brings back everything the archive holds: `backend.json` (applied with confirm, so collections the
  snapshot lacks are dropped), `handlers/`, `seed/`, every table's rows (records, app users, media records, content
  entries and versions, with ids carrying on from the snapshot) and the files in `.data/media`. The archive is
  unpacked and checked in full first, with the import checks above. If the definition cannot be applied, the old
  `handlers/` and `seed/` are put back and nothing else changes. Everyone is signed out. The logs of webhook
  deliveries, captured requests and push sends stay as they are. A `handlers/` or `seed/` that is a symbolic link
  stops a restore (409).
- **Reset to seed** empties each collection, starts its ids again and inserts its `seed` rows, checked like the first
  seeding, and replaces the app users with `auth.seedUsers` (everyone is signed out). One transaction: a bad seed row
  changes nothing (409). The definition, uploaded files and content entries stay.
- **Undo**: both save an automatic snapshot first (`Before restoring "<name>"`, `Before reset to seed`), and the answer
  names it as `before`. The newest 20 automatic snapshots are kept; named ones stay until deleted, up to 50 (then
  saving answers 409).
- One snapshot operation runs at a time. Saving takes a consistent copy of the database, so requests keep being
  answered.

## Migrations

A definition change migrates the database in one transaction: add column, drop column, rename (an explicit
admin call, because a diff cannot tell a rename from drop plus add), add/drop collection, unique indexes.
Dropping a column or collection (and changing a field's type) needs `?confirm=true`; without it the admin API
answers 409 with what would be lost. A `backend.json` edit on disk that would delete data is refused and the
old definition keeps running.

## Two listeners

| | Public | Admin | MCP (`serve` only) |
|---|---|---|---|
| Address | `0.0.0.0:<port>` | `127.0.0.1:<random>` | `127.0.0.1:<kept port>` |
| Auth | per endpoint | per-launch token (`Authorization: Bearer` or `x-tempo-token`) | per-install token (`Authorization: Bearer`) |
| Routes | your endpoints, `/__health`, `/__docs` | `/__admin/...` only | `POST /mcp` only |

The public listener answers 404 for every `/__admin` route (tested). The admin listener also rejects a
non-loopback `Host`. Admin routes: `definition` (get/put), `endpoints`, `collections` and field ops
(`rename` included), `data` (row browser), `content` (types, entries, publishing), `scenarios`, `requests`, `events` (SSE), `stats`, `openapi`, `reload`,
`info`, `project` and `share`.

`GET /__admin/project` gives the absolute paths of the project: the folder, the project file (`backend.json`), the
data folder (`.data`) and the SQLite database (`null` when the data is in memory). The app shows them when it opens a
project or attaches to an engine that's already running. The folder layout itself doesn't change. On a shared server
only the server owner can read them, because they name folders on that machine.

### Admin API response types

The shapes the admin routes send (engine info and project paths, stats, scenarios, the request log, rows, media, users and sessions, contract
reports, content entries and versions, live connections) are typed once, in `src/shared/admin-api.ts`. The routes
check their bodies against those types with `satisfies`. The app keeps an exact copy in
`app/src/api/admin-api.gen.ts`: after changing the engine file, run
`yarn workspace @rn-tempo/local-backend admin-api:write` and commit both. CI runs `admin-api:check`, which fails
when the copy differs. Keep the engine file to types only, with no imports, so the copy compiles in the app as is.

## Hot reload, logs, docs

- Admin changes and `backend.json` edits (debounced file watch) rebuild the route table in one assignment;
  requests already running finish on the old table.
- Request log: ring buffer plus SSE, redacted by key name, and `.data/logs/requests-YYYY-MM-DD.jsonl`
  (7 days, 50 MB cap). Engine log: `.data/logs/engine.log`.
- Devices on the network (T17.F1): a local engine notes each device that calls its own port from a local network
  address (private or link-local IPv4, unique or link-local IPv6), with a label read from its User-Agent (`iPhone`,
  `Pixel 8`, `Android device`), how many requests it sent and when. Loopback calls, this computer's own addresses,
  public addresses and share-link traffic are left out. `GET /__admin/devices/network` (viewer) lists those heard from
  in the last hour, at most 50, the most recent first. They are kept in memory only, and a team server lists none
  (`src/network-clients.ts`).
- `/__docs` is Swagger UI and `/__docs/openapi.json` the OpenAPI 3.1 document, built from the running definition.

### TypeScript types (T17.H4)

`types <dir> [--out <file>]`, `GET /__admin/types` (viewer, `{ "fileName": "api-types.ts", "text": "..." }`) and
**Save TypeScript types…** in the app's Settings make one TypeScript file for the app that calls the backend. It is
built from the same document as `/__docs/openapi.json`, so it covers collections (`Products` for `products`, and `ProductsInput` for
what a create or update takes), content types (`ContentArticle`), and for each operation its path parameters, query,
request body and first 2xx response (`AddPetParams`, `AddPetQuery`, `AddPetRequest`, `AddPetResponse`), which come
from an imported API file's schemas where there was one. A schema nested deeper than 12 levels becomes `unknown`.
The file holds types only, so it adds nothing to the app's bundle.

## Development

```sh
yarn workspace @rn-tempo/local-backend test
yarn workspace @rn-tempo/local-backend typecheck
yarn workspace @rn-tempo/local-backend lint
yarn workspace @rn-tempo/local-backend build   # dist/cli.mjs
```

## Web dashboard and npx (Z1)

`npx @rn-tempo/local-backend` (no arguments) is `web`: it prints a one-time login code, opens
`http://127.0.0.1:<port>/login` and serves the dashboard on `127.0.0.1` only. Backends live in `--backends-dir`
(default `~/.tempo-local-backend/backends`), each on its own public port. `yarn build:dashboard` builds the web
dashboard into `dashboard/` (it is shipped in the package and embedded in the single executable).
