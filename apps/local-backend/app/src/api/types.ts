// The shapes the Rust side and the engine's admin API return. Rust serializes with camelCase.

import type { RequestEntry } from './admin-api.gen';

export type RunState = 'stopped' | 'starting' | 'running' | 'error';

/** Why a new backend got another port than the one wanted (UX-4). */
export interface PortChange {
  requested: number;
  assigned: number;
  reason: string;
}

/** What creating a backend answers: its status, and the port change when its port was taken. */
export type CreatedBackend = BackendStatus & { portChange?: PortChange | null };

export interface BackendStatus {
  path: string;
  name: string;
  state: RunState;
  scheme: 'http' | 'https' | null;
  port: number | null;
  configuredPort: number | null;
  notice: string | null;
  /** The engine's last words when it stopped on its own. */
  error: string | null;
  /** A free port the engine offers after a start failed because the port was taken (UX-4). */
  suggestedPort?: number | null;
  logTail: string[];
}

export type Preset = 'tempo-template' | 'crud-starter' | 'shop-demo' | 'empty';

export interface FolderPick {
  path: string;
  empty: boolean;
  hasBackend: boolean;
}

export interface CertInfo {
  hasCert: boolean;
  hasCa: boolean;
  lan: string | null;
  /** Current LAN addresses the certificate does not name (M12). */
  missingAddresses: string[];
}

/** One of the fixed engine commands the app may run. */
export type CliAction =
  | { kind: 'certs' }
  | { kind: 'trustMac' }
  | { kind: 'trustIos'; device: string }
  | { kind: 'pushAndroid'; serial: string | null };

export interface CliOutput {
  code: number;
  stdout: string;
  stderr: string;
}

export interface Simulator {
  udid: string;
  name: string;
  runtime: string;
}

/** Where an app can run (T17.F1). `browsers` is the Mac's own trust store, which Safari, Chrome and Edge use. */
/** `networkDevice` is a phone or computer that called the backend over Wi-Fi; the engine lists those, not Rust (T17.F1). */
export type DeviceKind = 'iosSimulator' | 'androidEmulator' | 'androidDevice' | 'browsers' | 'networkDevice';

/** Whether a device accepts the local CA (T17.F2). `unknown` when the device does not say. */
export type DeviceTrust = 'trusted' | 'installedNotTrusted' | 'notInstalled' | 'unknown';

export interface Device {
  /** The simulator udid, the adb serial, `browsers`, or `lan:` and the network address. */
  id: string;
  kind: DeviceKind;
  name: string;
  /** The runtime (`iOS 18.0`), the API level (`API 35`), or a state such as `unauthorized`. */
  detail: string | null;
  /** The host the device reaches this computer on. `null` means the computer's network address. */
  host: string | null;
  trust: DeviceTrust;
  /** Why the state is what it is, or the step left to do. */
  trustNote: string | null;
  /** `false` for an Android device that is unauthorized or offline: nothing can be installed on it yet. */
  ready: boolean;
}

export interface DeviceList {
  devices: Device[];
  /** Tools that could not be used, such as adb missing, so an empty list is not read as "no devices". */
  problems: string[];
  /** Whether the local CA exists. Without it every state is unknown. */
  hasCa: boolean;
}

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  headers?: [string, string][];
  body?: string | null;
}

export interface HttpReply {
  status: number;
  body: string;
  ms: number;
  contentType: string | null;
}

export interface ImportFile {
  name: string;
  text: string;
}

export interface UploadSummary {
  uploaded: number;
  failed: string[];
}

/** What to show in the file manager: the backend folder, its database, or a saved request or folder under `requests/`. */
export type RevealTarget = 'folder' | 'database' | { requestFile: string } | { requestFolder: string };
export type DocsTarget = 'swagger' | 'openApi';

export interface UploadProgress {
  name: string;
  sent: number;
  total: number;
  index: number;
  count: number;
}

// ---- the definition (backend.json)

export const FIELD_TYPES = ['string', 'number', 'boolean', 'date', 'enum', 'json', 'relation', 'media'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FieldDef {
  name: string;
  type: FieldType;
  required?: boolean;
  unique?: boolean;
  default?: unknown;
  enumValues?: string[];
  relationTo?: string;
}

export interface CollectionDef {
  name: string;
  fields: FieldDef[];
  rows?: number;
}

/** A JSON Schema, as plain data. */
export type JsonSchema = Record<string, unknown>;

/** One test on the request; a scenario with `when` is picked when all of its conditions match. */
export interface ScenarioCondition {
  part: 'query' | 'header' | 'body' | 'param';
  /** A parameter or header name, or a JSON path into the body such as `$.user.id`. */
  name: string;
  test: 'equals' | 'contains' | 'present' | 'missing' | 'matches';
  value?: string;
}

/** Where a scenario hands over: after `after` responses in a row, or after the first request matching `when`. */
export interface ScenarioThen {
  /** The scenario that responds next, one of the endpoint's or a built-in; without it the normal response. */
  scenario?: string;
  after?: number;
  when?: ScenarioCondition[];
}

export interface Scenario {
  when?: ScenarioCondition[];
  status?: number;
  delayMs?: number;
  body?: unknown;
  headers?: Record<string, string>;
  /** From an imported API file: what the response is, and the schema of its body. */
  description?: string;
  schema?: JsonSchema;
  then?: ScenarioThen;
}

/** What a request must look like (from an imported API file). A request that does not match is flagged or answered 400, as `invalidRequests` says. */
export interface RequestSchemas {
  params?: JsonSchema;
  query?: JsonSchema;
  body?: JsonSchema;
  bodyRequired?: boolean;
  /** The request headers the endpoint expects. A required one that is missing is logged or refused, as `missingHeaders` says. */
  headers?: { name: string; required?: boolean; example?: string }[];
  /** When a required header is missing: `inherit` (the backend's setting), `log` or `reject` (400). */
  missingHeaders?: 'inherit' | 'log' | 'reject';
  /** When a request breaks `params`, `query` or `body`: `inherit` (the backend's setting), `log` or `reject` (400). */
  invalidRequests?: 'inherit' | 'log' | 'reject';
  /** An example request body, used by Try it. */
  example?: unknown;
}

export type HttpMethodName = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type EndpointType = 'crud' | 'static' | 'auth' | 'users' | 'upload' | 'download' | 'handler' | 'sse' | 'websocket' | 'graphql';

/** One rule of a WebSocket endpoint: the first whose `match` fits the message sends its `reply`. */
export interface WsRuleDef {
  match: { type?: string; jsonPath?: string; equals?: unknown; contains?: string; startsWith?: string; endsWith?: string };
  reply?: unknown;
  delayMs?: number;
  broadcast?: boolean;
}

/** One message of an SSE script. */
export interface SseMessageDef {
  event?: string;
  data?: unknown;
  delayMs?: number;
  repeat?: number;
}
export type CrudAction = 'list' | 'get' | 'create' | 'update' | 'delete';

/** A wait before answering: fixed, or a random one inside a range. */
export type LatencyDef = { fixedMs: number } | { minMs: number; maxMs: number };
export type NetworkPresetName = 'instant' | 'wifi' | '4g' | '3g-slow' | 'timeout' | 'custom';
export interface NetworkDef {
  preset: NetworkPresetName;
  downloadKbps?: number;
  uploadKbps?: number;
  timeoutMs?: number;
}

/** A reusable response: use it as a body with `{ "template": "name", "with": { ... } }`. */
export interface ResponseTemplateDef {
  status?: number;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface ResponsesDef {
  /** The wrapper of every success answer, with `"{{body}}"` where the endpoint's body goes. */
  success?: unknown;
  error?: { format?: 'problem' | 'dummyjson' | 'custom'; template?: unknown };
  headers?: Record<string, string>;
}

/** Simulated trouble. On an endpoint, every key it sets replaces the backend's; `rateLimit: null` turns an inherited limit off. */
export interface FaultsDef {
  rateLimit?: { requests: number; perSeconds: number; key?: 'ip' | 'user' | 'global' } | null;
  failureRate?: number;
  failureStatus?: number;
  failureBody?: unknown;
  dropRate?: number;
  offline?: boolean;
  slowUpload?: number;
  slowDownload?: number;
}

export type Rotation = 'matching' | 'sequential' | 'random';

interface EndpointBase {
  id: string;
  method: HttpMethodName;
  path: string;
  summary?: string;
  auth?: 'none' | 'bearer';
  latency?: LatencyDef | 'inherit';
  network?: NetworkDef | 'inherit';
  faults?: FaultsDef;
  /** `inherit` (default), `none`, or the name of a response template. */
  wrap?: string;
  headers?: Record<string, string>;
  aliases?: string[];
  tags?: string[];
  scenarios?: Record<string, Scenario>;
  /** How the route's own scenarios answer: by their rules (`matching`, the default), in order or at random (M20). */
  rotation?: Rotation;
  /** Fingerprint of the endpoint as an API file import made it. */
  importedFrom?: string;
}

export type EndpointDef = EndpointBase &
  (
    | {
        type: 'crud';
        collection: string;
        action: CrudAction;
        listShape?: 'dummyjson' | 'paged';
        searchFields?: string[];
        hiddenFields?: string[];
        ownerField?: string;
        defaultLimit?: number;
        unknownFields?: 'reject' | 'strip';
        deleteMarkers?: boolean;
        successStatus?: number;
        media?: 'id' | 'url' | 'object';
      }
    | { type: 'static'; status?: number; body?: unknown; request?: RequestSchemas }
    | { type: 'auth'; action: string }
    | { type: 'users'; action: 'add' | 'update' | 'get' }
    | { type: 'upload'; maxBytes?: number; multiple?: boolean }
    | { type: 'download' }
    | { type: 'handler'; file: string; timeoutMs?: number }
    | {
        type: 'graphql';
        schema?: { source?: 'collections' | 'sdl'; sdl?: string; collections?: string[]; hiddenFields?: string[] };
        resolvers?: Record<string, unknown>;
        maxDepth?: number;
        maxFields?: number;
        maxQueryBytes?: number;
        introspection?: boolean;
        requireAuth?: string[];
        maxOperationsPerConnection?: number;
        initTimeoutMs?: number;
        maxConnections?: number;
        maxConnectionsPerIp?: number;
      }
    | { type: 'websocket'; behavior?: 'echo' | 'rules'; rules?: WsRuleDef[]; on?: string[]; onConnect?: unknown; subprotocols?: string[]; maxPayloadBytes?: number; maxConnections?: number; maxConnectionsPerIp?: number; pingIntervalMs?: number; maxBufferedBytes?: number }
    | { type: 'sse'; script?: SseMessageDef[]; on?: string[]; retryMs?: number; heartbeatMs?: number; idleTimeoutMs?: number; maxConnections?: number; maxConnectionsPerIp?: number; bufferSize?: number }
  );

export interface Definition {
  name: string;
  port?: number;
  https?: boolean;
  /** Team server: `key` makes the public API need an access key. */
  publicAccess?: 'open' | 'key';
  /** Listen on 0.0.0.0 (true, the default) or only on 127.0.0.1. Applies when the backend starts. */
  listenOnNetwork?: boolean;
  auth?: {
    accessTtlMin?: number;
    maxAccessTtlMin?: number;
    refreshTtlDays?: number;
    otpCode?: string;
    otpResendSec?: number;
    mode?: 'bearer' | 'cookie' | 'both';
    seedUsers?: unknown[];
  };
  media?: { maxBytes?: number };
  latency?: { default?: LatencyDef };
  network?: NetworkDef;
  /** When a request leaves out a required header: `log` (the default) or `reject` (400). */
  missingHeaders?: 'log' | 'reject';
  /** When a request breaks its endpoint's request schemas: `log` (the default, flagged in Traffic) or `reject` (400). */
  invalidRequests?: 'log' | 'reject';
  testMode?: boolean;
  responses?: ResponsesDef;
  responseTemplates?: Record<string, ResponseTemplateDef>;
  collections?: CollectionDef[];
  endpoints?: EndpointDef[];
  /** API files imported into this backend, newest last. */
  imports?: ImportRecord[];
  [key: string]: unknown;
}

/** The kinds of file an import reads; matches the engine's `IMPORT_FORMATS`. */
export type ImportFormat = 'openapi-3.0' | 'openapi-3.1' | 'swagger-2.0' | 'postman-2.0' | 'postman-2.1' | 'mockoon' | 'insomnia-4' | 'insomnia-5' | 'bruno' | 'har' | 'curl';

export interface ImportRecord {
  source: string;
  format: ImportFormat;
  importedAt: string;
  hash: string;
}

// ---- importing an API file

/** Where an import reads from: the text of a chosen file, or an address the engine downloads. */
export type ImportSource = { kind: 'file'; name: string; text: string } | { kind: 'url'; url: string };

export type ChangeChoice = 'take-new' | 'keep-mine' | 'merge';

export interface ImportDiffEntry {
  id: string;
  method: string;
  path: string;
  tags: string[];
  summary?: string;
  /** Edited after the import that made it. */
  customized?: boolean;
  /** For a changed endpoint: what differs. */
  changes?: string[];
}

export interface ImportDiff {
  added: ImportDiffEntry[];
  removed: ImportDiffEntry[];
  changed: ImportDiffEntry[];
  unchanged: ImportDiffEntry[];
  skipped: { id: string; method: string; path: string; reason: string }[];
}

export interface ImportPreview {
  source: string;
  format: ImportRecord['format'];
  hash: string;
  title: string | null;
  total: number;
  byTag: Record<string, number>;
  warnings: string[];
  firstImport: boolean;
  diff: ImportDiff;
}

export interface ImportChoices {
  add: Record<string, boolean>;
  remove: Record<string, boolean>;
  change: Record<string, ChangeChoice>;
}

export interface ImportApplied {
  ok: boolean;
  applied: { added: string[]; removed: string[]; taken: string[]; kept: string[]; merged: string[] };
  notes: string[];
  warnings: string[];
}

// ---- admin API responses
// The shapes the engine's admin API sends live in one file in the engine; admin-api.gen.ts is
// an exact copy (scripts/admin-api.mjs writes it, and CI fails when the two differ).

export type {
  AppUser,
  BodyView,
  ContractDifference,
  ContractReport,
  DataPage,
  DifferenceKind,
  EndpointRef,
  EndpointStat,
  EntryDetail,
  EntryPage,
  EntryStatus,
  EntrySummary,
  EntryValues,
  EntryVersion,
  FaultCounts,
  LiveClient,
  LiveLine,
  Loss,
  MatchedBy,
  MediaItem,
  MediaPage,
  MediaUsage,
  MediaUse,
  MediaUsedBy,
  MethodMismatch,
  NetworkDevice,
  NetworkDeviceList,
  NetworkNote,
  NetworkPlatform,
  OperationStat,
  RequestEntry,
  Scenarios,
  Session,
  Stats,
  UsersPage,
} from './admin-api.gen';

export interface RequestEvent {
  backend: string;
  entry: RequestEntry;
}

export interface EventsState {
  backend: string;
  connected: boolean;
}

// ---- content (CMS)

export const CONTENT_FIELD_TYPES = ['string', 'text', 'richText', 'number', 'boolean', 'date', 'enum', 'media', 'json', 'list'] as const;
export type ContentFieldType = (typeof CONTENT_FIELD_TYPES)[number];

export interface ContentFieldDef {
  name: string;
  type: ContentFieldType;
  label?: string;
  required?: boolean;
  default?: unknown;
  enumValues?: string[];
}

export interface ContentTypeDef {
  name: string;
  label?: string;
  fields: ContentFieldDef[];
  localized?: boolean;
  singleton?: boolean;
  /** How many entries it has (a count the engine adds when listing). */
  entries?: number;
}

export interface ContentConfig {
  mount: string;
  locales: string[];
  defaultLocale: string;
  versionsKept: number;
}
