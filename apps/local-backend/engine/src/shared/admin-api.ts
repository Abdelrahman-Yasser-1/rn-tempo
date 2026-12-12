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
export type MatchedBy = 'header' | 'then' | 'forced' | 'when' | 'normal';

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
  /** Absent when the network settings did nothing to this request. */
  network?: NetworkNote;
  /** The GraphQL operation name (or `anonymous`) when the request was a GraphQL operation. */
  operation?: string;
  req: { headers?: unknown } & BodyView;
  res: BodyView;
}

// ---- data, media and users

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
