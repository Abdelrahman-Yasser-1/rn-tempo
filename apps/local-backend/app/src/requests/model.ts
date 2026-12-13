import type {
  RunnerEnvironment,
  RunnerHeader,
  RunnerRequest,
  RunnerResponse,
  SavedRequestInput,
} from '../api/admin-api.gen';

import type { AuthState } from './auth';

/** The methods the picker offers, in the design's order (R2). */
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

/** What each method is for, as the picker says it (R2). */
export const METHOD_HINT: Readonly<Record<string, string>> = {
  GET: 'read, no body',
  POST: 'create, body expected',
  PUT: 'replace, body expected',
  PATCH: 'partial update',
  DELETE: 'destructive',
  HEAD: 'headers only',
  OPTIONS: 'preflight',
};

/** A row the Params and Headers tables edit. Rows that are switched off stay in the tab only, never in the file. */
export type Row = Readonly<{
  id: string;
  enabled: boolean;
  key: string;
  value: string;
  description: string;
}>;

/** A row that reaches the request: switched on and named. */
const live = (row: Row): boolean => row.enabled && row.key.trim() !== '';

/** One open request. `path` is set once it is saved; `saved` is the file as last read or written, to tell edits apart. */
export type RequestTab = Readonly<{
  id: string;
  name: string;
  path?: string;
  pinned?: boolean;
  input: SavedRequestInput;
  saved?: string;
  /**
   * The rows of the Params, Headers and form tables as last edited. Rows switched off or still without a name live only
   * here (never in the file); the rest always match the request, which stays the source of truth.
   */
  rows?: Readonly<Partial<Record<RowTable, readonly Row[]>>>;
  /**
   * How the tab signs in, once picked under Authorization. The file holds only the header or query parameter it
   * writes, so a request opened from a file reads its Authorization header instead.
   */
  auth?: AuthState;
}>;

export type RowTable = 'params' | 'headers' | 'form';

export type Drafts = Readonly<{ tabs: readonly RequestTab[]; active: string | null }>;

const VARIABLE = /\{\{\s*(\$appUser:[^{}\s]{1,64}|\$?[A-Za-z0-9_.-]+)\s*\}\}/g;

/** A piece of a URL or value: plain text, or a `{{variable}}` with its name. */
export type Piece = Readonly<{ text: string; variable?: string }>;

/** Splits text into plain parts and `{{variables}}`, as the engine reads them. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const match of text.matchAll(VARIABLE)) {
    const index = match.index;
    if (index > last) out.push({ text: text.slice(last, index) });
    out.push({ text: match[0], variable: match[1] ?? '' });
    last = index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** The names of the `{{variables}}` a request uses, each once, in the order they appear. */
export function variablesOf(request: RunnerRequest): string[] {
  const texts = [request.url, ...request.headers.map((header) => header.value)];
  const body = request.body;
  if (body?.kind === 'json' || body?.kind === 'text') texts.push(body.text);
  if (body?.kind === 'form')
    texts.push(...body.fields.map((field) => ('value' in field ? field.value : '')));
  if (body?.kind === 'graphql')
    texts.push(body.query, body.variables ?? '', body.operationName ?? '');
  const names: string[] = [];
  for (const text of texts)
    for (const piece of pieces(text))
      if (piece.variable !== undefined && !names.includes(piece.variable))
        names.push(piece.variable);
  return names;
}

/**
 * The dynamic variables the engine fills in itself on each send, with what each gives. They match the engine's list
 * in `runner/send.ts`. Each name gets one value per send, so `{{$uuid}}` in the URL and in a header is the same id.
 */
export const DYNAMIC_VARIABLES: Readonly<Record<string, string>> = {
  $uuid: 'a new UUID each send',
  $guid: 'a new UUID each send',
  $randomUUID: 'a new UUID each send',
  $timestamp: 'the time of the send, in Unix seconds',
  $isoTimestamp: 'the time of the send, as an ISO date',
  $randomInt: 'a random whole number from 0 to 1000',
};

/** `{{$appUser:mona}}`: a fresh access token for this backend's app user `mona`, issued by the engine on each send. */
export const APP_USER_PREFIX = '$appUser:';

/**
 * What a variable stands for in an environment: its value, a secret that has one, a dynamic variable the engine
 * fills in, or nothing. A name starting with `$` is never read from the environment.
 */
export type Resolved =
  | { kind: 'value'; value: string }
  | { kind: 'secret' }
  | { kind: 'dynamic'; description: string }
  | { kind: 'missing' };

export function resolve(environment: RunnerEnvironment | undefined, name: string): Resolved {
  if (name.startsWith(APP_USER_PREFIX))
    return {
      kind: 'dynamic',
      description: `a new token for the app user ${name.slice(APP_USER_PREFIX.length)}, each send`,
    };
  if (name.startsWith('$')) {
    const description = Object.hasOwn(DYNAMIC_VARIABLES, name)
      ? DYNAMIC_VARIABLES[name]
      : undefined;
    return description === undefined ? { kind: 'missing' } : { kind: 'dynamic', description };
  }
  const variable = environment?.variables.find((item) => item.name === name);
  if (variable === undefined) return { kind: 'missing' };
  if (variable.secret === true)
    return variable.hasValue === true ? { kind: 'secret' } : { kind: 'missing' };
  return variable.value === undefined
    ? { kind: 'missing' }
    : { kind: 'value', value: variable.value };
}

let counter = 0;
/** A fresh id for a tab or a row. */
export function newId(prefix = 'r'): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}`;
}

export const emptyRow = (): Row => ({
  id: newId('row'),
  enabled: true,
  key: '',
  value: '',
  description: '',
});

/** The query string's pairs as rows, kept as written (nothing is decoded, so `{{variables}}` stay readable). */
export function paramsOf(url: string): Row[] {
  const at = url.indexOf('?');
  if (at < 0) return [];
  const query = url.slice(at + 1).split('#')[0] ?? '';
  return query
    .split('&')
    .filter((part) => part !== '')
    .map((part, index) => {
      const eq = part.indexOf('=');
      return {
        id: `q${String(index)}`,
        enabled: true,
        key: eq < 0 ? part : part.slice(0, eq),
        value: eq < 0 ? '' : part.slice(eq + 1),
        description: '',
      };
    });
}

/** The URL with its query string rewritten from the rows that are switched on. A fragment stays where it was. */
export function withParams(url: string, rows: readonly Row[]): string {
  const hash = url.indexOf('#');
  const fragment = hash < 0 ? '' : url.slice(hash);
  const bare = hash < 0 ? url : url.slice(0, hash);
  const at = bare.indexOf('?');
  const base = at < 0 ? bare : bare.slice(0, at);
  const query = rows
    .filter(live)
    .map((row) => (row.value === '' ? row.key.trim() : `${row.key.trim()}=${row.value}`))
    .join('&');
  return `${base}${query === '' ? '' : `?${query}`}${fragment}`;
}

export function headerRows(headers: readonly RunnerHeader[]): Row[] {
  return headers.map((header, index) => ({
    id: `h${String(index)}`,
    enabled: true,
    key: header.name,
    value: header.value,
    description: '',
  }));
}

/**
 * The rows a table shows: the stored rows while their live part (on, with a name) still matches what the request
 * holds, else the request's rows (keeping the ids and notes of the stored live rows by position, so focus stays put)
 * followed by the stored rows that are off or unnamed.
 */
export function reconcile(stored: readonly Row[] | undefined, derived: readonly Row[]): Row[] {
  if (stored === undefined) return [...derived];
  const current = stored.filter(live);
  const same =
    current.length === derived.length &&
    current.every(
      (row, index) => row.key.trim() === derived[index]?.key && row.value === derived[index].value,
    );
  if (same) return [...stored];
  return [
    ...derived.map((row, index) => ({
      ...row,
      id: current[index]?.id ?? newId('row'),
      description: current[index]?.description ?? row.description,
    })),
    ...stored.filter((row) => !live(row)),
  ];
}

export function headersOf(rows: readonly Row[]): RunnerHeader[] {
  return rows.filter(live).map((row) => ({ name: row.key.trim(), value: row.value }));
}

export const blankRequest = (): SavedRequestInput => ({
  request: { method: 'GET', url: '{{baseUrl}}/', headers: [] },
});

export function newTab(
  input: SavedRequestInput = blankRequest(),
  name = 'New request',
): RequestTab {
  return { id: newId('tab'), name, input };
}

/** The saved form of a tab's input, to compare against what is on disk. */
export const fingerprint = (input: SavedRequestInput): string => JSON.stringify(input);

export const isDirty = (tab: RequestTab): boolean =>
  tab.saved === undefined || tab.saved !== fingerprint(tab.input);

/** A name for an unsaved request, from its method and the last part of its path. */
export function suggestedName(request: RunnerRequest): string {
  const path =
    request.url
      .replace(/^\{\{[^}]*\}\}/, '')
      .replace(/^[a-z]+:\/\/[^/]+/i, '')
      .split(/[?#]/)[0] ?? '';
  const last = path
    .split('/')
    .filter((part) => part !== '')
    .pop();
  return last === undefined ? request.method : `${request.method} ${last}`;
}

/** The URL's path without the base, for history rows (`{{baseUrl}}/v1/products` reads `/v1/products`). */
export function shortUrl(url: string): string {
  const rest = url.replace(/^\{\{[^}]*\}\}/, '').replace(/^[a-z]+:\/\/[^/]+/i, '');
  return rest === '' ? url : rest;
}

const DRAFTS_KEY = 'mockyard.requests.v1:';
const LAYOUT_KEY = 'mockyard.requests.layout.v1';
const ENVIRONMENT_KEY = 'mockyard.requests.environment.v1:';

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const storage = (port?: StoragePort): StoragePort | undefined => {
  try {
    return port ?? window.localStorage;
  } catch {
    return undefined;
  }
};

const isAuth = (value: unknown): value is AuthState => {
  if (typeof value !== 'object' || value === null) return false;
  const auth = value as { kind?: unknown; name?: unknown; place?: unknown };
  if (auth.kind === 'none' || auth.kind === 'bearer' || auth.kind === 'basic') return true;
  return (
    auth.kind === 'apikey' &&
    typeof auth.name === 'string' &&
    (auth.place === 'header' || auth.place === 'query')
  );
};

/** A stored tab with its auth choice kept only when it is one this version knows. */
function withKnownAuth(tab: RequestTab): RequestTab {
  if (tab.auth === undefined || isAuth(tab.auth)) return tab;
  const rest: { -readonly [K in keyof RequestTab]?: RequestTab[K] } = { ...tab };
  delete rest.auth;
  return rest as RequestTab;
}

const isTab = (value: unknown): value is RequestTab => {
  if (typeof value !== 'object' || value === null) return false;
  const tab = value as Partial<RequestTab>;
  const request = tab.input?.request;
  return (
    typeof tab.id === 'string' &&
    typeof tab.name === 'string' &&
    typeof request === 'object' &&
    typeof request.method === 'string' &&
    typeof request.url === 'string' &&
    Array.isArray(request.headers)
  );
};

/** The open tabs of a backend, as the window left them. Anything unreadable starts over with no tabs. */
export function loadDrafts(backend: string, port?: StoragePort): Drafts {
  try {
    const raw = storage(port)?.getItem(DRAFTS_KEY + backend);
    if (raw === null || raw === undefined) return { tabs: [], active: null };
    const value = JSON.parse(raw) as { tabs?: unknown; active?: unknown };
    const tabs = Array.isArray(value.tabs) ? value.tabs.filter(isTab).map(withKnownAuth) : [];
    const active =
      typeof value.active === 'string' && tabs.some((tab) => tab.id === value.active)
        ? value.active
        : (tabs[0]?.id ?? null);
    return { tabs, active };
  } catch {
    return { tabs: [], active: null };
  }
}

export function saveDrafts(backend: string, drafts: Drafts, port?: StoragePort): void {
  try {
    storage(port)?.setItem(DRAFTS_KEY + backend, JSON.stringify(drafts));
  } catch {
    /* A full or blocked storage must never stop editing. */
  }
}

export function loadEnvironment(backend: string, port?: StoragePort): string {
  try {
    return storage(port)?.getItem(ENVIRONMENT_KEY + backend) ?? 'Local';
  } catch {
    return 'Local';
  }
}

export function saveEnvironment(backend: string, name: string, port?: StoragePort): void {
  try {
    storage(port)?.setItem(ENVIRONMENT_KEY + backend, name);
  } catch {
    /* As above. */
  }
}

/** Where the response sits: beside the request (the default) or below it. Kept for every backend. */
export type PaneLayout = 'beside' | 'below';

export function loadLayout(port?: StoragePort): PaneLayout {
  try {
    return storage(port)?.getItem(LAYOUT_KEY) === 'below' ? 'below' : 'beside';
  } catch {
    return 'beside';
  }
}

export function saveLayout(layout: PaneLayout, port?: StoragePort): void {
  try {
    storage(port)?.setItem(LAYOUT_KEY, layout);
  } catch {
    /* As above. */
  }
}

/** Bytes as people read them: `412 B`, `1.2 KB`, `3.4 MB`. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The response's Content-Type, lower case, without parameters. */
export function contentTypeOf(headers: readonly RunnerHeader[]): string {
  return (
    (headers.find((header) => header.name.toLowerCase() === 'content-type')?.value ?? '')
      .split(';')[0]
      ?.trim()
      .toLowerCase() ?? ''
  );
}

/** The body as text for the Pretty view: JSON indented by two spaces, anything else as it came. `null` for bytes. */
export function prettyBody(response: RunnerResponse): string | null {
  if (response.encoding === 'base64') return null;
  const type = contentTypeOf(response.headers);
  if (type.includes('json') || /^\s*[[{]/.test(response.body)) {
    try {
      return JSON.stringify(JSON.parse(response.body), null, 2);
    } catch {
      return response.body;
    }
  }
  return response.body;
}

/** The colour group of a status: 2xx worked, 3xx redirected, 4xx and 5xx failed. */
export const statusTone = (status: number): 'ok' | 'redirect' | 'bad' =>
  status >= 400 ? 'bad' : status >= 300 ? 'redirect' : 'ok';

/** Warnings shown above Send (R2): a body on GET or HEAD, and variables the environment has no value for. */
export function warningsFor(
  request: RunnerRequest,
  environment: RunnerEnvironment | undefined,
  environmentName: string,
): string[] {
  const out: string[] = [];
  if ((request.method === 'GET' || request.method === 'HEAD') && request.body !== undefined)
    out.push(`A ${request.method} request usually has no body. Many servers ignore it.`);
  if (request.body?.kind === 'file' && request.body.file.trim() === '')
    out.push('Write the path of the file to send. Send stops until it has one.');
  const unset = variablesOf(request).filter(
    (name) => resolve(environment, name).kind === 'missing',
  );
  const unknown = unset.filter((name) => name.startsWith('$'));
  if (unknown.length > 0)
    out.push(
      `${unknown.map((name) => `{{${name}}}`).join(', ')} ${unknown.length === 1 ? 'is not a dynamic variable' : 'are not dynamic variables'}. Send stops until ${unknown.length === 1 ? 'it is' : 'they are'} fixed.`,
    );
  const missing = unset.filter((name) => !name.startsWith('$'));
  if (missing.length > 0)
    out.push(
      `${missing.map((name) => `{{${name}}}`).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no value in ${environmentName}. Send stops until ${missing.length === 1 ? 'it has' : 'they have'} one.`,
    );
  return out;
}
