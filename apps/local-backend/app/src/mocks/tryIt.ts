import type { EndpointDef, HttpMethodName, HttpRequest, MatchedBy, RequestEntry, Scenario } from '../api/types';
import type { KeyValueRow } from '../components/KeyValueTable';
import { headerRows, exampleText, paramRows, schemaRows } from './request';
import { itemOf, itemProblem, newKey, uniqueName } from './responses';
import { quote } from './routes';

/**
 * The headers the engine sends for Try it (`PUBLIC_HEADERS` in src-tauri/src/proxy.rs and engine/src/hub-backends.ts).
 * Any other header is left out of the request, so the screen names it.
 */
export const SENDABLE_HEADERS = ['accept', 'authorization', 'content-type', 'x-tempo-scenario'] as const;
const SENDABLE = new Set<string>(SENDABLE_HEADERS);

/** The request as Try it edits it. `path` holds the backend's base path and any filled-in path params. */
export interface TryDraft {
  method: HttpMethodName;
  path: string;
  query: KeyValueRow[];
  headers: KeyValueRow[];
  body: string;
}

/** The request as built for sending: what the engine gets, what it leaves out, and every header for cURL. */
export interface BuiltRequest {
  request: HttpRequest;
  /** The path without its query, as the engine's request log keeps it. */
  path: string;
  /** Header names Try it cannot send. */
  leftOut: string[];
  /** Every header the request has, the left-out ones too, for Copy as cURL. */
  allHeaders: [string, string][];
}

export const takesBody = (method: HttpMethodName): boolean => method === 'POST' || method === 'PUT' || method === 'PATCH';

/** Where the engine mounts a route: its base path, then the route path (engine/src/router.ts `mountPath`). */
export function mountPath(basePath: string | undefined, path: string): string {
  const joined = `${basePath ?? ''}${path === '/' ? '' : path}`;
  return joined === '' ? '/' : joined;
}

const row = (key: string, value: string, enabled: boolean, description: string): KeyValueRow => ({ id: newKey('try'), enabled, key, value, description });

/**
 * The first draft of a route's request, from its Request definition: the path with the path params that have an example
 * filled in, the query params, the headers and the example body. A route that takes a body starts with Content-Type.
 */
export function draftFor(endpoint: EndpointDef, basePath: string | undefined): TryDraft {
  let path = endpoint.path;
  for (const param of paramRows(endpoint)) {
    if (param.example !== undefined) path = path.replace(`:${param.name}`, encodeURIComponent(param.example));
  }
  const query = schemaRows(endpoint.type === 'static' ? endpoint.request?.query : undefined).map((field) =>
    row(field.name, field.example ?? '', field.required || field.example !== undefined, field.required ? `${field.type}, required` : field.type),
  );
  const headers = headerRows(endpoint)
    .filter((header) => !(endpoint.auth === 'bearer' && header.name.toLowerCase() === 'authorization'))
    .map((header) => row(header.name, header.example, header.required || header.example !== '', header.required ? 'Required' : ''));
  const sendsBody = takesBody(endpoint.method);
  if (sendsBody && !headers.some((header) => header.key.toLowerCase() === 'content-type')) headers.push(row('Content-Type', 'application/json', true, ''));
  return { method: endpoint.method, path: mountPath(basePath, path), query, headers, body: sendsBody ? exampleText(endpoint) : '' };
}

/** The query string of the enabled rows that have a name, without the `?`. */
export function queryString(rows: readonly KeyValueRow[]): string {
  const params = new URLSearchParams();
  for (const item of rows) if (item.enabled && item.key.trim() !== '') params.append(item.key.trim(), item.value);
  return params.toString();
}

/**
 * The request to send. A token from Act as becomes the Authorization header (and replaces one typed in the table); a body
 * without a Content-Type gets `application/json`; a GET sends no body.
 */
export function buildRequest(draft: TryDraft, token: string | null): BuiltRequest {
  const path = draft.path.trim() === '' ? '/' : draft.path.trim();
  const search = queryString(draft.query);
  const body = draft.method === 'GET' || draft.body.trim() === '' ? null : draft.body;
  const all: [string, string][] = [];
  for (const header of draft.headers) {
    const name = header.key.trim();
    if (!header.enabled || name === '') continue;
    if (token !== null && name.toLowerCase() === 'authorization') continue;
    all.push([name, header.value]);
  }
  if (token !== null) all.push(['Authorization', `Bearer ${token}`]);
  if (body !== null && !all.some(([name]) => name.toLowerCase() === 'content-type')) all.push(['Content-Type', 'application/json']);
  const sent = all.filter(([name]) => SENDABLE.has(name.toLowerCase()));
  const leftOut = all.filter(([name]) => !SENDABLE.has(name.toLowerCase())).map(([name]) => name);
  return { request: { method: draft.method, path: search === '' ? path : `${path}?${search}`, headers: sent, body }, path, leftOut, allHeaders: all };
}

/** A cURL command for the request as built, with every header (cURL can send the ones Try it leaves out). */
export function curlOf(built: BuiltRequest, origin: string): string {
  const parts = ['curl'];
  if (built.request.method !== 'GET') parts.push('-X', built.request.method);
  parts.push(quote(`${origin.replace(/\/+$/, '')}${built.request.path}`));
  for (const [name, value] of built.allHeaders) parts.push('-H', quote(`${name}: ${value}`));
  if (built.request.body !== null && built.request.body !== undefined) parts.push('--data', quote(built.request.body));
  return parts.join(' ');
}

const pathOf = (url: string): string => url.split('?')[0] ?? url;
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether a logged request reached this route: the same method and a path the route's pattern matches. */
export function forRoute(endpoint: EndpointDef, basePath: string | undefined): (entry: RequestEntry) => boolean {
  const pattern = mountPath(basePath, endpoint.path)
    .split(/(:[A-Za-z0-9_]+)/)
    .map((part) => (part.startsWith(':') ? '[^/]+' : escape(part)))
    .join('');
  const regex = new RegExp(`^${pattern}/?$`);
  return (entry) => entry.method.toUpperCase() === endpoint.method && regex.test(pathOf(entry.url));
}

/** The log entry of a request Try it sent: the newest one after `after` with its method and path. */
export function sentEntry(entries: readonly RequestEntry[], after: number, method: string, path: string): RequestEntry | undefined {
  return entries
    .filter((entry) => entry.id > after && entry.method.toUpperCase() === method && pathOf(entry.url) === path)
    .reduce<RequestEntry | undefined>((newest, entry) => (newest === undefined || entry.id > newest.id ? entry : newest), undefined);
}

/** A response body to read: JSON pretty-printed, anything else as it came. */
export function prettyText(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** The size of a body in bytes, as UTF-8. */
export const byteSize = (text: string): number => new TextEncoder().encode(text).length;

/** Why a matched scenario responded, after "matched by …". */
export const MATCHED_WHY: Record<MatchedBy, string> = {
  header: 'the X-Tempo-Scenario header named it',
  then: 'the scenario before it handed over',
  forced: 'it is the scenario picked in Responses',
  when: 'the request met its when conditions',
  rotation: 'the route rotates through its scenarios',
  normal: 'no scenario applied, so the route sent its normal response',
};

/** What the engine logs in place of a value it hides. */
const HIDDEN = '[REDACTED]';
/** Headers a scenario does not keep: the server sets them, or they describe it or a session (engine/src/runner/save-scenario.ts). */
const NOT_KEPT = /^(content-type|content-length|content-encoding|transfer-encoding|connection|keep-alive|date|server|etag|last-modified|vary|age|via|alt-svc|set-cookie|strict-transport-security|x-powered-by|access-control-.*|x-tempo-.*|upgrade|te|trailer)$/i;

/** The response headers worth keeping in a scenario, from the log (hidden values left out). */
export function keptHeaders(entry: RequestEntry | undefined): Record<string, string> {
  const headers = entry?.res.headers ?? {};
  return Object.fromEntries(Object.entries(headers).filter(([name, value]) => !NOT_KEPT.test(name) && !value.includes(HIDDEN)));
}

/** A name to offer for the saved scenario: a copy of the scenario that responded, else the status. */
export function suggestedName(status: number, entry: RequestEntry | undefined, names: readonly string[]): string {
  const from = entry?.scenario !== undefined && entry.matchedBy !== 'normal' ? `${entry.scenario}Copy` : `status${String(status)}`;
  return uniqueName(from, names);
}

/**
 * The response as a scenario named `name`: its status, its JSON body and the headers worth keeping. A body that is not
 * JSON cannot be saved, since a scenario sends JSON. `names` are the route's scenario names now.
 */
export function scenarioFromResponse(
  response: { status: number; body: string },
  entry: RequestEntry | undefined,
  name: string,
  names: readonly string[],
): { scenario: Scenario } | { error: string } {
  const trimmed = name.trim();
  if (names.includes(trimmed)) return { error: `This route already has a scenario named "${trimmed}".` };
  const scenario: Scenario = { status: response.status };
  if (response.body.trim() !== '') {
    try {
      scenario.body = JSON.parse(response.body) as unknown;
    } catch {
      return { error: 'This response body is not JSON, and a scenario sends JSON.' };
    }
  }
  const headers = keptHeaders(entry);
  if (Object.keys(headers).length > 0) scenario.headers = headers;
  const problem = itemProblem(itemOf('try', trimmed, scenario), [...names, trimmed]);
  if (problem !== null) return { error: `${problem.charAt(0).toUpperCase()}${problem.slice(1)}.` };
  return { scenario };
}

/** The route with the scenario added after its others, for `PUT /endpoints/:id`, as the Responses tab saves it. */
export function withScenario(endpoint: EndpointDef, name: string, scenario: Scenario): EndpointDef {
  return { ...endpoint, scenarios: { ...(endpoint.scenarios ?? {}), [name.trim()]: scenario } };
}
