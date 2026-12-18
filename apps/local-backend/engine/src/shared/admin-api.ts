/**
 * The admin API contract: the shapes of the admin API's JSON responses, shared by the engine and the app.
 *
 * This file is the one source. The engine builds its responses from these types, and
 * `app/src/api/admin-api.gen.ts` is an exact copy that `node scripts/admin-api.mjs` writes. CI runs the same
 * script with `--check`, which fails when the copy and this file differ.
 *
 * Keep the file self-contained: no imports and no runtime code, only types, so the copy compiles in the app as is.
 */

// ---- the engine and its project

/** `GET /info`: the running engine. */
export interface EngineInfo {
  name: string;
  /** When this engine started (ISO 8601). */
  startedAt: string;
  port: number;
  https: boolean;
  /** Why the last reload failed, or null when it worked. */
  lastReloadError: string | null;
}

/**
 * `GET /project`: where the project lives on disk, as absolute paths. The app shows them when it opens a project
 * or attaches to an engine that is already running. Only the owner may read them, because they name the
 * folders of the machine the engine runs on.
 */
export interface ProjectLocation {
  /** The project folder. */
  folder: string;
  /** The project file, `backend.json` in the folder. */
  definitionFile: string;
  /** The data folder, `.data` in the folder: the database, certificates, logs and media. */
  dataFolder: string;
  /** The SQLite database in the data folder, or null when the engine keeps its data in memory. */
  database: string | null;
}

// ---- stats

/** Request counts and latency percentiles (milliseconds) of one endpoint. */
export interface EndpointStat {
  id: string;
  count: number;
  errors: number;
  p50: number;
  p95: number;
  /** The status of the latest request (0 when the connection closed without a response). Endpoints only. */
  lastStatus?: number;
}

/** The same, for one GraphQL operation of an endpoint. */
export interface OperationStat extends EndpointStat {
  operation: string;
}

/** Simulated failures counted since the engine started. */
export interface FaultCounts {
  rateLimited: number;
  failed: number;
  dropped: number;
  offline: number;
}

/** `GET /stats`. */
export interface Stats {
  requestsPerMinute: number;
  total: number;
  errors: number;
  /** Share of requests that got a status of 400 or more, 0 to 1. */
  errorRate: number;
  endpoints: EndpointStat[];
  /** GraphQL operations, by endpoint and operation name. */
  operations?: OperationStat[];
  /** Rows per collection. */
  collections: Record<string, number>;
  faults?: FaultCounts;
}

// ---- scenarios

/** How the scenario of a request was chosen: `then` when an earlier scenario handed over, `normal` when the endpoint responded without one. */
export type MatchedBy = 'header' | 'then' | 'forced' | 'rotation' | 'when' | 'normal';

/** `GET /scenarios`. */
export interface Scenarios {
  /** The scenario forced per endpoint id. */
  active: Record<string, string>;
  endpoints: { id: string; scenarios: string[] }[];
}

// ---- the request log

/** A logged body, redacted. A string holding the first part of the JSON text when `truncated` is true. */
export interface BodyView {
  body?: unknown;
  truncated?: true;
}

/** What the engine's delay and throttle settings did to one request. */
export interface NetworkNote {
  /** Milliseconds the response was held back before the endpoint ran (a timeout counts its whole wait). */
  delayMs?: number;
  /** Where the delay came from: `scenario`, `endpoint`, `default`, `preset` or `timeout`. */
  delaySource?: string;
  downloadKbps?: number;
  uploadKbps?: number;
  /** The connection was closed without a response (the `timeout` preset). */
  timedOut?: true;
  /** Test mode zeroed the delays and throttling. */
  testMode?: true;
}

/** One request of the request log (`GET /requests` and the live stream). */
export interface RequestEntry {
  /** Counts up from 1 for the life of the server; also the SSE event id. */
  id: number;
  at: string;
  method: string;
  /** The URL with sensitive query values redacted. */
  url: string;
  status: number;
  ms: number;
  scenario?: string;
  /** Absent when no endpoint was reached. */
  matchedBy?: MatchedBy;
  /** The headers the endpoint marks `required` that the request left out. Absent when none were. */
  missingHeaders?: string[];
  /** The fields that break the endpoint's `request` schemas (the imported API spec), when the endpoint answered anyway (T17.H4). */
  requestIssues?: { path: string; message: string }[];
  /** Absent when the network settings did nothing to this request. */
  network?: NetworkNote;
  /** The GraphQL operation name (or `anonymous`) when the request was a GraphQL operation. */
  operation?: string;
  /** No endpoint answered, so the request went to the proxy target (T17.H2). */
  proxied?: true;
  /** The request came through the backend's share link. Absent for requests on the backend's own port. */
  source?: 'shared';
  req: { headers?: unknown } & BodyView;
  /** `headers` are the ones the backend set on its response, redacted. Absent on entries with no response of their own (a closed connection, a WebSocket message). */
  res: { headers?: Record<string, string> } & BodyView;
}

// ---- devices on the network (T17.F1)

/** What a device's User-Agent says it runs: `ios` and `android` for phones and tablets, `other` for the rest. */
export type NetworkPlatform = 'ios' | 'android' | 'other';

/** A device that sent this backend requests over the local network: a phone on the same Wi-Fi, or another computer. */
export interface NetworkDevice {
  /** Its address on the local network, as the backend saw it. */
  address: string;
  /** From its User-Agent (`iPhone`, `Pixel 8`, `Android device`, `Device`); a label only, never checked. */
  name: string;
  platform: NetworkPlatform;
  /** The system version (`iOS 18.1`, `Android 15`) or what sent the requests (`App (OkHttp)`, `Browser`), when it says. */
  detail: string | null;
  /** The first and the last request it sent (ISO 8601). */
  firstSeen: string;
  lastSeen: string;
  /** How many requests it sent since the engine started, or since it was last forgotten. */
  requests: number;
}

/**
 * `GET /devices/network`: the devices heard from over the local network in the last `windowMinutes`, the most recent
 * first. Loopback calls and this computer's own addresses are left out. Only a local engine keeps them: a team server
 * answers an empty list.
 */
export interface NetworkDeviceList {
  devices: NetworkDevice[];
  windowMinutes: number;
}

// ---- data, media and users

/** `POST /content/tables/:table/generate`: how many rows were added, the seed that makes them again, and their ids. */
export interface GenerateRowsResult {
  created: number;
  seed: string;
  ids: number[];
}

/**
 * `GET /endpoints/:id/request`: what a route expects in its JSON body. `definition`: the route's own `request`. `builtin`:
 * the rules of an `auth`, `users` or `graphql` endpoint, with an example that works (the first seed user's login for `auth`
 * login). `none`: no JSON body rules (a CRUD route reads its fields from its table).
 */
export interface EndpointRequestRules {
  source: 'definition' | 'builtin' | 'none';
  /** JSON Schema of the body: field names, types and which are required. */
  body?: unknown;
  bodyRequired?: boolean;
  example?: unknown;
}

/** `POST /endpoints/:id/rotation/reset`: the endpoint's rotation starts again from its first scenario. */
export interface RotationReset {
  ok: true;
  endpointId: string;
}

/** `GET /data/:collection`. */
export interface DataPage {
  rows: Record<string, unknown>[];
  total: number;
  skip: number;
  limit: number;
}

/** `GET /media/usage`. */
export interface MediaUsage {
  files: number;
  bytes: number;
  maxBytes: number;
}

/** One stored file. */
export interface MediaItem {
  id: string;
  url: string;
  originalName: string;
  mime: string;
  size: number;
  createdAt: string;
}

/** `GET /media`. */
export interface MediaPage {
  items: MediaItem[];
  total: number;
  skip: number;
  limit: number;
}

/**
 * One place that points at a stored file: a table record whose `media` field holds its id, or a content entry whose
 * `media` field holds it in one or more locales. `label` is the record's first text value, when it has one.
 */
export type MediaUse =
  | { kind: 'record'; collection: string; id: number; field: string; label: string | null }
  | { kind: 'entry'; type: string; id: number; field: string; title: string | null; status: EntryStatus; locales: string[] };

/** `GET /media/:id/used-by`: every record and content entry that points at the file. */
export interface MediaUsedBy {
  uses: MediaUse[];
}

/** An app user as the admin API shows it: never a password hash. Extra profile fields may follow. */
export interface AppUser {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  disabled: boolean;
  hasPassword: boolean;
  createdAt: string;
}

/** `GET /users`. */
export interface UsersPage {
  users: AppUser[];
  total: number;
  skip: number;
  limit: number;
}

/** A signed-in session of an app user (one refresh-token family). */
export interface Session {
  id: number;
  userId: number;
  username: string;
  family: string;
  createdAt: string;
  expiresAt: string;
}

/** What a destructive change would delete. */
export interface Loss {
  kind: 'collection' | 'field' | 'contentType' | 'contentField' | 'contentLocale';
  /** The collection, or for the `content*` kinds the content type name (empty when a whole locale goes). */
  collection: string;
  field?: string;
  /** A removed locale (`contentLocale`). */
  locale?: string;
  /** Rows, entries or values that would go. */
  rows: number;
}

// ---- contract checks against an OpenAPI file

export interface EndpointRef {
  method: string;
  path: string;
}

export type DifferenceKind = 'status' | 'missing-property' | 'not-required' | 'type' | 'nullable' | 'enum';

/** One way the backend's response differs from the file's, with the property path (`products[].price`). */
export interface ContractDifference extends EndpointRef {
  status: string;
  /** `""` for the whole body. */
  property: string;
  kind: DifferenceKind;
  expected: string;
  actual: string;
  message: string;
}

export interface MethodMismatch extends EndpointRef {
  /** The methods the backend has on that path. */
  backendMethods: string[];
}

/** `POST /contract-check`. */
export interface ContractReport {
  /** `true` when nothing is missing and nothing differs. Extra endpoints do not count. */
  ok: boolean;
  /** In the file, not in the backend. */
  missing: EndpointRef[];
  /** In the backend, not in the file (information only). */
  extra: EndpointRef[];
  methodMismatches: MethodMismatch[];
  differences: ContractDifference[];
  /** Endpoints whose responses could not be compared. */
  unchecked: (EndpointRef & { status: string; reason: string })[];
  counts: { fileEndpoints: number; backendEndpoints: number; matched: number };
}

// ---- content

export type EntryStatus = 'draft' | 'published' | 'scheduled';

/** Per locale, the field values of an entry. */
export type EntryValues = Record<string, Record<string, unknown>>;

export interface EntrySummary {
  id: number;
  type: string;
  slug: string | null;
  status: EntryStatus;
  publishAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  title: string | null;
  /** The locales that have values. */
  locales: string[];
}

/** `GET /content/entries`. */
export interface EntryPage {
  items: EntrySummary[];
  total: number;
  skip: number;
  limit: number;
}

export interface EntryDetail {
  id: number;
  type: string;
  slug: string | null;
  status: EntryStatus;
  publishAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  values: EntryValues;
}

export interface EntryVersion {
  version: number;
  reason: 'create' | 'save' | 'revert';
  savedAt: string;
  slug: string | null;
  /** The locales that had values in this version. */
  locales: string[];
}

// ---- live connections

/** A client connected to an SSE, WebSocket or GraphQL endpoint. The address is only a short hash. */
export interface LiveClient {
  id: string;
  connectedAt: string;
  ipHash: string;
  user?: string;
  protocol?: string;
  messagesIn: number;
  messagesOut: number;
}

/** One line of a live endpoint's log. */
export interface LiveLine {
  at: string;
  /** `in` came from a client, `out` went to one, `event` is a forwarded data change, `system` is a connect or disconnect. */
  direction: 'in' | 'out' | 'event' | 'system';
  clientId?: string;
  event?: string;
  text: string;
}

// ---- snapshots

/** A named snapshot kept in the backend's `.data/snapshots/`: the whole backend archive (`snapshot.ts` format). */
export interface SnapshotInfo {
  id: string;
  name: string;
  createdAt: string;
  /** Size of the archive file. */
  bytes: number;
  /** Saved by the engine before a restore or a reset, not by a person. */
  automatic: boolean;
}

/** The answer of a restore: the snapshot that now runs, and the automatic one saved just before (to undo). */
export interface SnapshotRestore {
  restored: SnapshotInfo;
  before: SnapshotInfo;
}

/** The answer of "Reset to seed": rows now in each collection, app users after seeding, and the snapshot saved first. */
export interface SeedReset {
  before: SnapshotInfo;
  rows: Record<string, number>;
  users: number;
}

// ---- generated types (T17.H4)

/** `GET /types`: TypeScript types for an app that calls this backend, as one file. */
export interface GeneratedTypes {
  /** A suggested file name, `api-types.ts`. */
  fileName: string;
  text: string;
}

// ---- proxy recordings (T17.H2)

/**
 * A proxied response kept while `proxy.record` is on: the newest for each method, path and status. Headers that may
 * carry a credential and the ones a mock sets itself are left out, and sensitive body values read `[REDACTED]`.
 */
export interface ProxyRecording {
  /** `METHOD path status`, for example `GET /api/orders 200`. */
  key: string;
  method: string;
  /** The request path without the query, as the app sent it (base path included). */
  path: string;
  status: number;
  /** How many responses with this method, path and status came. */
  count: number;
  /** When the newest one came. */
  at: string;
  headers: Record<string, string>;
  /** The JSON body, with `{{` kept as text. Absent for an empty body. */
  body?: unknown;
  /** The names of the headers that were left out. */
  droppedHeaders: string[];
  /** Why this response cannot become a scenario (a body that is not JSON, or too large). */
  problem?: string;
}

/** `GET /proxy/recordings` and `DELETE /proxy/recordings`. */
export interface ProxyRecordingList {
  /** The proxy is on and recording. */
  recording: boolean;
  recordings: ProxyRecording[];
}

/** `POST /proxy/recordings/apply`: what was added to `backend.json`, and the recordings that were not used. */
export interface ProxyApplyResult {
  created: { id: string; method: string; path: string; status: number }[];
  scenarios: { endpointId: string; name: string; status: number }[];
  skipped: { key: string; reason: string }[];
}

// ---- request checks (T17.H3)

/** One expected request. Every field but `path` is optional. */
export interface RequestExpectation {
  /** A label shown in the result. Default: the method and path. */
  name?: string;
  /** `GET`, `POST`, … (any case), or `WS` for a live connection. Default: any method. */
  method?: string;
  /**
   * The path, without the query. `:name` stands for one segment and a final `*` for the rest of the path, so
   * `/products/:id` matches `/products/7` and `/files/*` matches `/files/a/b.png`. A trailing slash is ignored.
   */
  path: string;
  /** Query values that must be present with exactly these values. Other query values are allowed. */
  query?: Record<string, string>;
  /**
   * Part of the JSON body: an object matches when each key it lists matches (other keys are allowed), an array when it has
   * the same length and each item matches in order, anything else when it is equal.
   */
  body?: unknown;
  /** How many matching requests: a number for exactly that many, or `{ min, max }` (min 0 when left out). Default: at least one. */
  count?: number | { min?: number; max?: number };
  /** Only requests at or after this time (ISO 8601). */
  since?: string;
  /** Only requests before this time (ISO 8601). */
  until?: string;
}

/** A request that reached the expected path but missed on something else. */
export interface NearMiss {
  id: number;
  method: string;
  url: string;
  /** What did not match, in a few words (`method was GET`, `body.quantity was 1, expected 2`). */
  reason: string;
}

export interface ExpectationResult {
  /** The expectation's `name`, or its method and path. */
  name: string;
  ok: boolean;
  /** What was expected, in words: `POST /orders with a matching body, at least once`. */
  expected: string;
  /** How many requests matched. */
  found: number;
  /** The ids of the matching requests, oldest first. */
  requestIds: number[];
  /** Up to three requests to the same path that missed on the method, the query or the body, newest first. Empty when ok. */
  nearMisses: NearMiss[];
  /** One line for a person: `ok`, or what went wrong. */
  message: string;
}

export interface ExpectationReport {
  ok: boolean;
  results: ExpectationResult[];
}

/** `POST /requests/check`: the expectations, and optionally only requests after this log id. */
export interface RequestCheck {
  expectations: RequestExpectation[];
  after?: number;
}

// ---- request runner (phase E)

/** One header of a runner request, in order. Names keep the case they were written in. */
export interface RunnerHeader {
  name: string;
  value: string;
}

/** One field of a multipart form body: a value, or a file named by its path (the file is read only when sent). */
export type RunnerFormField = { name: string; value: string } | { name: string; file: string };

/**
 * A runner request's body. `json` and `text` keep the exact text (the Content-Type header says what it is);
 * `form` is a multipart body. A urlencoded body is `text` with its Content-Type header. `graphql` is a query with its
 * variables (JSON text, `{{variables}}` allowed) and operation name: a GET sends them in the query string, any other
 * method as a JSON body. `file` sends a file's bytes as they are (a binary body). A file, here or in a form field, is a
 * path inside the backend folder, and only a local engine sends one.
 */
export type RunnerBody = { kind: 'json'; text: string } | { kind: 'text'; text: string } | { kind: 'form'; fields: RunnerFormField[] } | { kind: 'file'; file: string } | RunnerGraphqlBody;

/** A GraphQL body of the runner (T17.E7). */
export interface RunnerGraphqlBody {
  kind: 'graphql';
  query: string;
  /** The variables as JSON text (an object); empty or left out for none. */
  variables?: string;
  operationName?: string;
}

/** A request of the request runner. `{{variables}}` stay as written until the request is sent. */
export interface RunnerRequest {
  method: string;
  url: string;
  headers: RunnerHeader[];
  body?: RunnerBody;
}

/** `POST /runner/parse-curl`: the request a cURL command describes, and what was left out of it. */
export interface CurlParse {
  request: RunnerRequest;
  /** One line per option that was ignored or could not be followed (`--compressed is ignored`). */
  warnings: string[];
}

/**
 * `POST /runner/body-schema` (T17.E2 schema hints): for a request (`{ request, environment? }`, its `{{variables}}`
 * filled as a send fills them), the JSON body this backend's endpoint at that method and URL expects. Empty when the
 * request goes to another server or no endpoint matches; `endpoint` alone when the endpoint takes no JSON body.
 */
export interface RunnerBodySchema {
  /** The endpoint the request reaches, like `POST /api/todos/{id}`. */
  endpoint?: string;
  /** The endpoint needs a body. */
  required?: boolean;
  /** The body's JSON Schema, with its references put in place. */
  schema?: unknown;
  /** An example body, when the endpoint has one. */
  example?: unknown;
}

/**
 * `POST /runner/oauth2-token` (T17.E2, local engine): signs in `{ client, user, scope? }` with this backend's OAuth
 * provider, as its sign-in page would, and keeps the tokens as `Local`'s secret `{{token}}` and `{{refreshToken}}`.
 */
export interface RunnerOauthToken {
  /** `saved` when the tokens are kept as `Local`'s `{{token}}`; `failed` when they could not be. */
  saved: 'saved' | 'failed';
  /** Seconds the access token works for. */
  expiresIn: number;
  scope: string;
  /** What the ID token says, when `openid` was asked for. */
  idTokenClaims?: Record<string, unknown>;
}

/**
 * `POST /runner/graphql-schema`: a GraphQL server's schema, fetched with the introspection query sent to the request's
 * URL with its headers (a send's `environment`, `variables` and `settings` apply).
 */
export interface RunnerGraphqlSchema {
  /** The schema as SDL. */
  sdl: string;
  queryType?: string;
  mutationType?: string;
  subscriptionType?: string;
  /** The fields of each root type, by name. */
  operations: { query: string[]; mutation: string[]; subscription: string[] };
  /** Named types, built-in scalars included and introspection types left out. */
  typeCount: number;
}

/** The languages the Code sheet writes. */
export type CodeTarget = 'curl' | 'fetch' | 'axios' | 'python' | 'swift' | 'kotlin' | 'dart';

/** `POST /runner/code`: the request as code. */
export interface GeneratedCode {
  target: CodeTarget;
  /** A label for the sheet: `cURL`, `JavaScript (fetch)`, `Python (requests)` … */
  label: string;
  code: string;
}

/** How `POST /runner/send` sends. Every field is optional. */
export interface RunnerSendSettings {
  /** Follow redirects, up to 10 (default true). */
  followRedirects?: boolean;
  /** Give up after this many milliseconds for the whole exchange, redirects included (default 30000, at most 300000). */
  timeoutMs?: number;
  /** Accept any TLS certificate, for local servers with a self-signed one (default false). Not used on a team server. */
  insecureTls?: boolean;
  /**
   * Send the cookie jar's cookies that match each address and keep the ones the responses set (default true). A local
   * engine only: a team server keeps no jar.
   */
  cookies?: boolean;
  /**
   * An HTTP proxy to send through, `http://host:port` or `http://user:password@host:port` (`{{variables}}` allowed, so
   * a password can stay in an environment's secrets). https addresses go through a CONNECT tunnel. A local engine only.
   */
  proxy?: string;
}

/** `POST /runner/send`: the request, the values for its `{{variables}}`, and how to send it. */
export interface RunnerSend {
  request: RunnerRequest;
  /** The name of an environment whose variables fill in the request (`Local` is built in). `variables` win over it. */
  environment?: string;
  variables?: Record<string, string>;
  settings?: RunnerSendSettings;
}

/** Where the time of the last exchange went, in milliseconds. A step that did not happen (no DNS for an IP, no TLS for http) is left out. */
export interface RunnerTiming {
  totalMs: number;
  dnsMs?: number;
  connectMs?: number;
  tlsMs?: number;
  /** From the request being written to the first byte of the response. */
  firstByteMs?: number;
  downloadMs?: number;
}

/** One redirect that was followed. */
export interface RunnerRedirect {
  status: number;
  url: string;
}

/** `POST /runner/send`: what came back. */
export interface RunnerResponse {
  /** The URL that answered, after redirects. */
  url: string;
  status: number;
  statusText: string;
  /** In order, repeated headers (`set-cookie`) as separate entries. */
  headers: RunnerHeader[];
  /** `utf8` for text, `base64` for other bytes. A compressed body is decompressed first. */
  encoding: 'utf8' | 'base64';
  body: string;
  /** The body's size in bytes as it came over the wire (before decompressing). */
  size: number;
  /** The body was cut at 16 MB. */
  truncated: boolean;
  timing: RunnerTiming;
  redirects: RunnerRedirect[];
  /** `network` from a local engine; `in-process` on a team server, where the backend answers its own API without a network call. */
  via: 'network' | 'in-process';
  /**
   * Set when the send reached this backend's own login, refresh or logout endpoint (a local engine only): the token it
   * answered with was kept as the `Local` environment's `{{token}}` (and `{{refreshToken}}`), a logout forgot them, or
   * they could not be kept (the keychain refused).
   */
  localToken?: 'saved' | 'cleared' | 'failed';
}

/** What a check reads from the response (T17.E5): the status, a header, a value in a JSON body, the body text or the time in milliseconds. */
export type RunnerCheckSource = 'status' | 'header' | 'json' | 'body' | 'time';

/** How a check compares. Values are compared as text, except `lessThan` and `greaterThan`, which compare numbers. */
export type RunnerCheckOp = 'equals' | 'notEquals' | 'contains' | 'notContains' | 'exists' | 'notExists' | 'lessThan' | 'greaterThan';

/**
 * A check on a response (T17.E5), set in a form, with no code. `path` is the header's name for `header` and a JSON path
 * for `json` (`data.token`, `items[0].id`, `$.user.name`; `items.length` counts a list). `value` is left out for
 * `exists` and `notExists`.
 */
export interface RunnerCheck {
  source: RunnerCheckSource;
  path?: string;
  op: RunnerCheckOp;
  value?: string;
}

/** Copies a value of the response into a variable (T17.E5), for example the login token for the requests after it. */
export interface RunnerExtract {
  variable: string;
  source: 'header' | 'json';
  path: string;
}

/** The outcome of one check. `actual` is what the response held (left out when it held nothing), cut at 200 characters. */
export interface RunnerCheckResult {
  check: RunnerCheck;
  passed: boolean;
  actual?: string;
  /** Why it failed, in a sentence. */
  message?: string;
}

/** `POST /runner/checks`: runs checks and extracts on a response the runner got. */
export interface RunnerChecksInput {
  response: { status: number; headers: RunnerHeader[]; encoding: 'utf8' | 'base64'; body: string; timing?: { totalMs: number } };
  checks?: RunnerCheck[];
  extract?: RunnerExtract[];
}

/** What `POST /runner/checks` answers. `variables` holds the values extracted; `missing` names the extracts that found nothing. */
export interface RunnerChecksOutcome {
  passed: boolean;
  results: RunnerCheckResult[];
  variables: Record<string, string>;
  missing: string[];
}

/**
 * A saved request (T17.E1): one file in the project, `requests/<collection>/<folders…>/<name>.json`. `path` is that
 * file's path inside `requests/` without `.json` (`Todos/Auth/Sign in`); its first part is the collection.
 */
export interface SavedRequest {
  path: string;
  name: string;
  request: RunnerRequest;
  settings?: RunnerSendSettings;
  description?: string;
  /** Checks a collection run applies to the response (T17.E5). With none, the request passes on a status below 400. */
  checks?: RunnerCheck[];
  /** Values a collection run copies into variables for the requests after this one (T17.E5). */
  extract?: RunnerExtract[];
  /** Responses saved with the request as examples (T17.E3), oldest first. Saving the request keeps them. */
  examples?: RunnerExample[];
}

/**
 * A response kept with a saved request (Save as example, T17.E3): its status, headers and text body. Headers that can
 * carry a session or a key (`Set-Cookie`, `Authorization`, names with token, secret, key or password) are left out,
 * since the file is committed with the folder.
 */
export interface RunnerExample {
  name: string;
  status: number;
  statusText: string;
  headers: RunnerHeader[];
  body: string;
  /** When it was saved (ISO 8601). */
  savedAt: string;
}

/** `PUT /runner/example?path=…`: a response to keep as an example. One with the same name is replaced. */
export interface RunnerExampleInput {
  name: string;
  status: number;
  statusText?: string;
  headers?: RunnerHeader[];
  body: string;
}

/** The answer of `PUT /runner/example`: the saved request, and the headers that were left out. */
export interface RunnerExampleSaved {
  saved: SavedRequest;
  leftOut: string[];
}

/** `PUT /runner/request?path=…`: what the file holds. */
export interface SavedRequestInput {
  request: RunnerRequest;
  settings?: RunnerSendSettings;
  description?: string;
  checks?: RunnerCheck[];
  extract?: RunnerExtract[];
}

/** One request in the tree, without its headers and body. */
export interface RunnerRequestSummary {
  path: string;
  name: string;
  method: string;
  url: string;
}

/** A collection (top level) or a folder inside one: a real folder under `requests/`. Entries are sorted by name, numbers in order (`2 …` before `10 …`). */
export interface RunnerFolder {
  path: string;
  name: string;
  folders: RunnerFolder[];
  requests: RunnerRequestSummary[];
}

/** `GET /runner/requests`: the collections, and the files that could not be read (they are left as they are). */
export interface RunnerTree {
  collections: RunnerFolder[];
  problems: { path: string; message: string }[];
}

/** `POST /runner/move`: renames or moves a saved request or a folder. Nothing is overwritten. */
export interface RunnerMove {
  from: string;
  to: string;
}

/** `POST /runner/duplicate`: copies a saved request or a folder beside itself as `Name copy` (then `Name copy 2`, …). */
export interface RunnerDuplicate {
  from: string;
}

/**
 * `PUT /runner/order`: the order of what a collection or folder holds (`folder` "" for the collections). Kept in the
 * folder's hidden `.folder.json`; names it doesn't hold are dropped, and what `order` leaves out lists after, by name.
 * The answer is the same shape, with the order as kept.
 */
export interface RunnerOrder {
  folder: string;
  order: string[];
}

/**
 * How a folder signs in its requests. A request that sets no auth of its own (no `Authorization` header, or for an API
 * key no header or query parameter of that name) gets the nearest folder's. Values may hold `{{variables}}`.
 */
export type RunnerFolderAuth =
  | { kind: 'bearer'; token: string }
  | { kind: 'basic'; username: string; password: string }
  | { kind: 'apikey'; name: string; place: 'header' | 'query'; value: string }
  /** Act as app user: a fresh access token for this backend's user (a user name or email), as `{{$appUser:<user>}}`. */
  | { kind: 'appuser'; user: string };

/**
 * `GET /runner/folder-settings?path=…` and `PUT /runner/folder-settings`: a collection's or folder's own variables,
 * auth and headers, kept in its hidden `.folder.json` (so they are committed with it: put a real token in an environment's
 * secret and write `{{token}}` here). A send names its saved request's `path`, and a run its folder, to use them:
 * an environment's values win over a folder's, and an inner folder's over an outer one's.
 */
export interface RunnerFolderSettings {
  path: string;
  variables: { name: string; value: string }[];
  auth?: RunnerFolderAuth;
  /**
   * Headers every request inside sends, unless it sets a header of that name itself (names compare without case).
   * Values may hold `{{variables}}`. At most 50.
   */
  headers?: { name: string; value: string }[];
}

/**
 * `GET /runner/folder-settings?path=…&inherited=true`: what a saved request (or folder) gets from the folders around
 * it: their variables and headers merged, inner over outer, and the nearest auth with the folder it comes from.
 */
export interface RunnerInherited {
  variables: Record<string, string>;
  auth?: RunnerFolderAuth;
  authFrom?: string;
  /** The folders' headers, an inner folder's over an outer one's of the same name, each with the folder it comes from. */
  headers?: { name: string; value: string; from: string }[];
}

/** The answer of `POST /runner/move` and `POST /runner/duplicate`: where the entry is now. */
export interface RunnerMoved {
  path: string;
  kind: 'request' | 'folder';
}

/**
 * One variable of an environment. A secret's value is never written to the project's files or sent back: it is kept in
 * the backend's `.data/secrets.json`, and answers say only whether it has one (`hasValue`).
 */
export interface RunnerVariable {
  name: string;
  value?: string;
  secret?: boolean;
  /** In answers, for a secret: a value is stored. */
  hasValue?: boolean;
  /**
   * In answers, for a plain variable: the value set on this machine only (`PUT /runner/environments/:name/overrides`),
   * kept in `.data`, never in the project. Sends use it over `value`.
   */
  override?: string;
}

/** An environment, a file `environments/<name>.json`. `Local` is built in (`builtIn`): `baseUrl` is this backend's address. */
export interface RunnerEnvironment {
  name: string;
  builtIn?: boolean;
  variables: RunnerVariable[];
  /**
   * Headers every request sent with it gets, unless it or its folders set one of the same name (T17.E2). Set with
   * `PUT /runner/environments/:name/defaults`; `Local` has none.
   */
  headers?: RunnerHeader[];
  /** The auth every request sent with it gets, unless it or its folders set their own. */
  auth?: RunnerFolderAuth;
}

/** `PUT /runner/environments/:name/defaults`: replaces the headers and auth an environment gives its requests. */
export interface RunnerEnvironmentDefaults {
  headers?: RunnerHeader[];
  auth?: RunnerFolderAuth;
}

/** `PUT /runner/environments/:name`. A secret sent without a value keeps the value it has. */
export interface RunnerEnvironmentInput {
  variables: RunnerVariable[];
}

/** One request sent from a local engine, newest first in `GET /runner/history` (the last 200 are kept). The request is stored as written, before its variables are filled in. */
export interface RunnerHistoryEntry {
  at: string;
  request: RunnerRequest;
  environment?: string;
  status?: number;
  totalMs?: number;
  size?: number;
  /** Why it got no answer, when it got none. */
  error?: string;
}

/**
 * A cookie in the runner's jar (`GET /runner/cookies`), set by a server's Set-Cookie and sent back on later requests to
 * addresses it matches. `hostOnly` cookies (set without a Domain) go to that exact host only. `expires` is absent for a
 * session cookie, which the jar keeps until it is cleared.
 */
export interface RunnerCookie {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  expires?: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
}

/** `GET /runner/cookies`: the jar's live cookies, by domain, path and name. */
export interface RunnerCookieList {
  cookies: RunnerCookie[];
}

/**
 * `POST /runner/run`: runs every saved request of a collection or folder, one after the other. `variables` win over the
 * environment's values. `only` runs just the requests at those paths (Re-run failed), in the same order; the requests
 * skipped don't run, so values they would have copied are not set.
 */
export interface RunnerRun {
  collection: string;
  environment?: string;
  variables?: Record<string, string>;
  only?: string[];
}

/**
 * One request of a run. It passes when it gets an answer and every check passes; a request without checks passes on a
 * status below 400, and an extract that finds nothing fails it. `url` is as written, before its variables are filled in.
 */
export interface RunnerRunResult {
  path: string;
  name: string;
  method?: string;
  url?: string;
  passed: boolean;
  /** A live request (a WebSocket or an event stream) is not sent in a run: it stays open, so it has no result to check. It counts as neither passed nor failed, and `error` says why. */
  skipped?: boolean;
  status?: number;
  totalMs?: number;
  size?: number;
  /** Why it failed or was skipped: no answer, a status of 400 or more, a failed check, an extract that found nothing, a missing variable or a file that could not be read. */
  error?: string;
  /** The checks and how each went, when the request has checks. */
  checks?: RunnerCheckResult[];
  /** The names of the variables this request set for the ones after it (never their values, which can be tokens). */
  extracted?: string[];
}

/** What `POST /runner/run` (and the CLI's `run`) answers. Results are in the order they ran. */
export interface RunnerRunReport {
  collection: string;
  environment?: string;
  startedAt: string;
  totalMs: number;
  total: number;
  passed: number;
  failed: number;
  /** Live requests the run did not send, when there were any. `total` is `passed + failed + skipped`. */
  skipped?: number;
  results: RunnerRunResult[];
}

/** `POST /runner/junit`: a run's report, as `POST /runner/run` answered it, written as JUnit XML. */
export interface RunnerJunit {
  xml: string;
}

/**
 * `POST /runner/save-scenario`: saves a runner response as a scenario on the endpoint that answers `method` and `url`
 * (by its path, so a response from a real server can be saved on the mock), or on `endpointId`. An existing scenario of
 * that name is replaced only with `replace`.
 */
export interface RunnerSaveScenario {
  method: string;
  url: string;
  endpointId?: string;
  name: string;
  response: { status: number; headers: RunnerHeader[]; encoding: 'utf8' | 'base64'; body: string; truncated?: boolean };
  replace?: boolean;
}

/** The scenario as saved in `backend.json`. `{{` in the body and headers is written `\{{`, so it is answered as it is. */
export interface RunnerScenario {
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
}

/** What `POST /runner/save-scenario` answers. `droppedHeaders` are the response headers left out (the mock sets them itself, or they describe the server or a session). */
export interface RunnerSavedScenario {
  endpointId: string;
  name: string;
  created: boolean;
  scenario: RunnerScenario;
  droppedHeaders: string[];
}

/** The kinds of live connection the runner opens (T17.E7). */
export type RunnerLiveKind = 'websocket' | 'sse';

/**
 * `POST /runner/live`: opens a WebSocket or an event stream (SSE) from the engine. `request` gives the URL (`ws:`, `wss:`,
 * `http:` or `https:`) and headers; an event stream also uses its method and body. `environment` and `variables` fill in
 * `{{variables}}` as a send does.
 */
export interface RunnerLiveOpen {
  kind: RunnerLiveKind;
  request: RunnerRequest;
  /** WebSocket subprotocols to offer. */
  protocols?: string[];
  environment?: string;
  variables?: Record<string, string>;
  /** `timeoutMs` limits the handshake; `insecureTls` accepts any certificate. */
  settings?: RunnerSendSettings;
}

/** A live connection the engine holds for the runner. */
export interface RunnerLiveSession {
  id: string;
  kind: RunnerLiveKind;
  /** The URL as connected, variables filled in. */
  url: string;
  state: 'open' | 'closed';
  openedAt: string;
  closedAt?: string;
  /** Why it closed: the close code and reason, the server ending the stream, an error, or a close from the runner. */
  closeReason?: string;
  /** The HTTP status of the handshake (101) or the stream's response. */
  status: number;
  /** The response headers of the handshake or the stream. */
  headers: RunnerHeader[];
  /** The subprotocol the server picked. */
  protocol?: string;
  sent: number;
  received: number;
  /** The `seq` of the newest message. */
  lastSeq: number;
}

/** One message of a live connection, numbered from 1 in arrival order. */
export interface RunnerLiveMessage {
  seq: number;
  at: string;
  /** `in` from the server, `out` from the runner, `info` for the connection itself (opened, closed). */
  direction: 'in' | 'out' | 'info';
  /** `binary` data is base64. An SSE message is `event`, with its `event` name and `eventId` when the server sent them. */
  type: 'text' | 'binary' | 'event' | 'info';
  data: string;
  event?: string;
  eventId?: string;
  /** The data was cut at 1 MB. */
  truncated?: boolean;
}

/** `GET /runner/live/:id?after=<seq>`: the connection and its messages after `after` (the newest 1000 are kept). */
export interface RunnerLiveRead {
  session: RunnerLiveSession;
  messages: RunnerLiveMessage[];
  /** Messages after `after` that were no longer kept. */
  dropped: number;
}

// ---- share links (T17.I2)

/** Who may open a share link: anyone with the key (the default), a signed-in team member, or anyone at all. */
export type ShareVisibility = 'private' | 'team' | 'public';

/** How long a share link lives. `never` keeps it until it is revoked or the backend stops. */
export type ShareExpiry = '1h' | '8h' | '24h' | 'never';

/** Why the last share link ended. */
export type ShareEndReason = 'revoked' | 'expired' | 'tunnel-closed' | 'backend-stopped';

/** The backend's active share link. */
export interface ActiveShare {
  /** The public address of the tunnel, with no key in it. */
  url: string;
  /** The address to hand out: `url` with `?key=` for a private link, else `url`. */
  link: string;
  /** The provider carrying the link: `cloudflared`, or `team-relay` for a team link. */
  provider: string;
  /** The team server's origin for a team link (the team token is never shown), else null. */
  relay: string | null;
  visibility: ShareVisibility;
  /** The share key of a private link, or null. Only the owner can read it. */
  key: string | null;
  expiry: ShareExpiry;
  /** When the link stops by itself (ISO 8601), or null for `never`. */
  expiresAt: string | null;
  /** Only GET and HEAD requests get through. */
  readOnly: boolean;
  /** Requests a minute the link lets through, for all its visitors together. */
  rateLimitPerMinute: number;
  startedAt: string;
  /** Requests the link has let through so far. */
  requests: number;
  /** Shown for a public link, which anyone who finds the address can use. */
  warning?: string;
}

/** `GET /share`, `POST /share` and `DELETE /share`: the share provider and the backend's share link. */
export interface ShareStatus {
  provider: {
    /** For example `cloudflared`. */
    name: string;
    available: boolean;
    /** Why the provider can't run here, for example that `cloudflared` is not installed. */
    reason?: string;
  };
  /** The active link, or null when the backend is not shared. */
  share: ActiveShare | null;
  /** How the last link ended, or null when none has ended since the backend started. */
  lastEnded: { reason: ShareEndReason; at: string } | null;
}

// ---- MCP and agent activity (T17.G4)

/** How much an agent may do: `read-only` reads, `standard` also makes changes a snapshot undoes, `full` allows everything. */
export type McpProfileName = 'read-only' | 'standard' | 'full';

/** What a tool may do, which decides the profiles it is in. */
export type McpToolScope = 'read' | 'write' | 'destructive' | 'handlers' | 'external-http';

/** The MCP settings kept for every backend on this computer. A change applies to the next tool call. */
export interface McpSettingsInfo {
  /** False closes the MCP endpoint; true opens it again on the same port when it can. */
  enabled: boolean;
  profile: McpProfileName;
  /** Tools turned off by name, on top of what the profile leaves out. */
  disabledTools: string[];
}

/** `GET /mcp`: the endpoint, the settings and every tool with whether the settings allow it. */
export interface McpStatus {
  /** False on a backend that can't serve MCP, such as one on a team server. */
  available: boolean;
  /** Why it isn't available. */
  reason?: string;
  /** The Streamable HTTP address on 127.0.0.1, or null while the endpoint is closed. */
  url: string | null;
  /** The backend folder, for the stdio command `mcp <dir>`. */
  dir: string;
  settings: McpSettingsInfo;
  tools: { name: string; title: string; scope: McpToolScope; allowed: boolean }[];
}

/** `GET /mcp/token`: the token every MCP client sends as `Authorization: Bearer <token>`. */
export interface McpToken {
  token: string;
}

/** One agent in `GET /mcp/agents`. The token is never listed. */
export interface McpAgent {
  id: string;
  name: string;
  createdAt: string;
  /** When the agent last called any backend's MCP endpoint, or `null` if it never has. */
  lastUsedAt: string | null;
  /** The most the agent may do: `read-only`, `standard` or `full`. The app's own MCP setting can only narrow it further. */
  profile: 'read-only' | 'standard' | 'full';
}

/** `POST /mcp/agents` body: `{ name, profile? }`. The answer is `McpAgentCreated`. */
export interface McpAgentCreate {
  name: string;
  profile?: 'read-only' | 'standard' | 'full';
}

/** `POST /mcp/agents` answer (201): the token is shown this once and stored hashed. */
export interface McpAgentCreated {
  id: string;
  name: string;
  token: string;
}

/** One caller in `GET /mcp/connections` (this backend, since it started). `agentId` is `null` for the shared token. */
export interface McpConnection {
  agentId: string | null;
  name: string;
  transport: 'http' | 'stdio';
  lastSeenAt: string;
  /** Seen in the last 60 seconds. */
  live: boolean;
}

/** One MCP tool call in the Agent activity feed. */
export interface AgentActivityEntry {
  id: string;
  at: string;
  tool: string;
  title: string;
  scope: McpToolScope;
  ok: boolean;
  /** The one-line answer the agent got, or its error. */
  summary: string;
  /** The automatic snapshot saved before this call's batch: restoring it undoes every change of the batch. */
  undo?: string;
}

/** `GET /mcp/activity`: the newest tool calls first. */
export interface AgentActivityList {
  entries: AgentActivityEntry[];
}

/** Machine-local folder trust, GET/PUT /__admin/trust. */
export interface FolderTrustInfo {
  path: string;
  trusted: boolean;
  required: boolean;
  handlers: number;
}

/** Local public API key: GET /__admin/access-key and POST /__admin/access-key/rotate (admin only). */
export interface LocalAccessKey { key: string; }

/** GET /__hub/backends/:id/cert-info, recomputed for the current network. */
export interface CertificateStatus {
  hasCert: boolean;
  hasCa: boolean;
  lan: string | null;
  missingAddresses: string[];
}
