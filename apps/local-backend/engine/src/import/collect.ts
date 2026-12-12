import { createHash } from 'node:crypto';

import { MAX_DELAY_MS } from '../constants.ts';
import { DefinitionError, EndpointSchema, HTTP_METHODS, type HttpMethod } from '../schema.ts';
import { endpointId } from '../shared/problem.ts';

import { camel, fingerprint, type ImportedApi, type ImportedEndpoint, type ImportFormat } from './openapi.ts';

type Json = Record<string, unknown>;

/**
 * The shared half of the collection, HAR and cURL importers (T17.H5). Each format reads its file into requests with the
 * responses it saved, and this turns them into static endpoints the same way: one endpoint per route, one scenario per
 * saved response, the first 2xx one as the default answer.
 */

/** A response a collection saved for a request (a Postman example, a Mockoon response, a HAR entry's response). */
export interface DraftResponse {
  /** The example's own name, for the scenario name. */
  name?: string;
  status: number;
  /** The body as the file has it: text (parsed as JSON here) or a value that is already JSON. */
  body?: unknown;
  /** Headers to send with this answer. Only formats whose headers are written for a mock set them. */
  headers?: Record<string, string>;
  delayMs?: number;
}

/** One request of a collection, before it becomes an endpoint. */
export interface DraftRequest {
  method: string;
  /** A full URL, a path, or a URL that starts with a `{{variable}}`. */
  url: string;
  /** How warnings name the request, usually its name in the collection. */
  label: string;
  summary?: string;
  /** Folder names, which become tags. */
  tags?: string[];
  /** Query parameter names the request sends. */
  query?: string[];
  /** The request signs in with a bearer token (or OAuth 2). */
  bearer?: boolean;
  responses: DraftResponse[];
}

export interface CollectOptions {
  format: ImportFormat;
  title: string | undefined;
  /** The file text, for the hash. */
  text: string;
  /** Warnings the format already found; more are added here. */
  warnings: string[];
  basePath?: string;
  /** Collection variables, so a `{{baseUrl}}` that holds a path keeps it. */
  variables?: Record<string, string>;
  /** Turn number and id-like segments (`/users/42`) into parameters, for recorded traffic (HAR). */
  guessIds?: boolean;
  /** Keep only the first saved response of each status (recorded traffic repeats them). */
  onePerStatus?: boolean;
  /** Who reads the result: "request" for collections, "entry" for HAR. */
  noun?: string;
}

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const METHOD_SET = new Set<string>(HTTP_METHODS);
const MAX_SUMMARY = 300;
const MAX_TAG = 100;

/** `{{name}}`, `{{ _.name }}` (Insomnia), `{name}` or `:name`: the variable's name, or undefined for plain text. */
function variableName(segment: string): string | undefined {
  const braces = /^\{\{\s*(?:_\.)?([^{}\s]+)\s*\}\}$/.exec(segment) ?? /^\{([^{}]+)\}$/.exec(segment);
  if (braces !== null) return braces[1];
  const colon = /^:([A-Za-z0-9_.-]+)$/.exec(segment);
  return colon?.[1];
}

const looksLikeId = (segment: string): boolean => /^\d+$/.test(segment) || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment) || /^[0-9a-f]{16,}$/i.test(segment);

/** What a leading `{{variable}}` adds to the path: the path of the URL it holds, or nothing. */
function variablePath(name: string, variables: Record<string, string> | undefined): string {
  const value = variables?.[name] ?? variables?.[name.replace(/^_\./, '')];
  if (value === undefined) return '';
  try {
    return new URL(value).pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export type RouteOf = { path: string; params: string[] } | { problem: string };

/**
 * The endpoint path of a request URL: the scheme, host, query and fragment go; `{{id}}`, `{id}` and `:id` segments become
 * `:id` parameters. A leading `{{baseUrl}}` stands for the host, and keeps the path of the URL it holds when it has one.
 */
export function routeOf(raw: string, options: { variables?: Record<string, string>; guessIds?: boolean } = {}): RouteOf {
  let rest = raw.trim();
  const cut = rest.search(/[?#]/);
  if (cut >= 0) rest = rest.slice(0, cut);
  let prefix = '';
  const scheme = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i.exec(rest);
  if (scheme !== null) rest = rest.slice(scheme[0].length);
  else {
    const lead = /^\{\{\s*([^{}]+?)\s*\}\}/.exec(rest);
    if (lead !== null) {
      prefix = variablePath(lead[1] ?? '', options.variables);
      rest = rest.slice(lead[0].length);
    }
  }
  if (rest.includes('{%')) return { problem: 'uses a template tag in its URL' };
  const params: string[] = [];
  const out: string[] = [];
  let guessed = 0;
  for (const segment of `${prefix}/${rest}`.split('/')) {
    if (segment === '') continue;
    const name = variableName(segment);
    if (name !== undefined) {
      let safe = name.replace(/[^A-Za-z0-9_]/g, '_') || 'param';
      for (let n = 2; params.includes(safe); n += 1) safe = `${name.replace(/[^A-Za-z0-9_]/g, '_')}${String(n)}`;
      params.push(safe);
      out.push(`:${safe}`);
      continue;
    }
    if (segment.includes('{') || segment.includes('}')) return { problem: 'mixes text and a variable in one path segment, which the backend cannot route' };
    if (options.guessIds === true && looksLikeId(segment)) {
      guessed += 1;
      const safe = guessed === 1 ? 'id' : `id${String(guessed)}`;
      params.push(safe);
      out.push(`:${safe}`);
      continue;
    }
    out.push(segment);
  }
  return { path: `/${out.join('/')}`, params };
}

/** The body of a saved response as JSON: a value as is, text parsed. `undefined` with `text: true` when the text is not JSON. */
export function jsonBody(body: unknown): { value?: unknown; text?: boolean } {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'string') return { value: body };
  if (body.trim() === '') return {};
  try {
    return { value: JSON.parse(body) as unknown };
  } catch {
    return { text: true };
  }
}

const routeKey = (method: string, path: string): string => `${method} ${path.replace(/:[A-Za-z0-9_]+/g, ':')}`;

interface Group {
  method: HttpMethod;
  path: string;
  params: string[];
  first: DraftRequest;
  query: Set<string>;
  responses: DraftResponse[];
}

function scenarioName(response: DraftResponse, taken: Record<string, unknown>): string {
  const code = String(response.status);
  const suffix = camel(response.name ?? '').slice(0, 30);
  let name = suffix === '' ? code : `${code} ${suffix}`;
  for (let n = 2; taken[name] !== undefined; n += 1) name = `${code} ${suffix === '' ? '' : `${suffix} `}${String(n)}`.trim();
  return name;
}

const objectOf = (names: Iterable<string>, required: boolean): Json | undefined => {
  const list = [...names];
  if (list.length === 0) return undefined;
  return { type: 'object', properties: Object.fromEntries(list.map((name) => [name, { type: 'string' }])), ...(required ? { required: list } : {}) };
};

/** Turns the requests of a collection into endpoints. Requests on the same route become one endpoint with all their responses. */
export function collect(drafts: DraftRequest[], options: CollectOptions): ImportedApi {
  const { warnings } = options;
  const noun = options.noun ?? 'request';
  const nouns = noun.endsWith('y') ? `${noun.slice(0, -1)}ies` : `${noun}s`;
  const groups = new Map<string, Group>();
  const skippedMethods = new Map<string, number>();
  let textBodies = 0;
  let badStatus = 0;
  let noResponse = 0;

  for (const draft of drafts) {
    const method = draft.method.trim().toUpperCase();
    if (!METHOD_SET.has(method)) {
      skippedMethods.set(method === '' ? '(none)' : method, (skippedMethods.get(method) ?? 0) + 1);
      continue;
    }
    const route = routeOf(draft.url, { ...(options.variables === undefined ? {} : { variables: options.variables }), ...(options.guessIds === true ? { guessIds: true } : {}) });
    if ('problem' in route) {
      warnings.push(`${method} ${draft.label} ${route.problem}; it was skipped.`);
      continue;
    }
    const key = routeKey(method, route.path);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { method: method as HttpMethod, path: route.path, params: route.params, first: draft, query: new Set(draft.query ?? []), responses: [...draft.responses] });
    else {
      for (const name of draft.query ?? []) group.query.add(name);
      group.responses.push(...draft.responses);
      if (options.guessIds !== true && options.onePerStatus !== true) warnings.push(`${method} ${draft.label} answers the same route as another ${noun}; their responses were put together on one endpoint.`);
    }
  }
  for (const [method, count] of skippedMethods) warnings.push(`${String(count)} ${count === 1 ? noun : nouns} with the method ${method} ${count === 1 ? 'was' : 'were'} skipped: the backend answers GET, POST, PUT, PATCH and DELETE.`);

  const endpoints: ImportedEndpoint[] = [];
  const ids = new Set<string>();
  for (const group of groups.values()) {
    const { method, path, first } = group;
    const label = `${method} ${path}`;
    const scenarios: Record<string, Json> = {};
    const seen = new Set<number>();
    let chosen: Json | undefined;
    let chosenHeaders: Record<string, string> | undefined;
    for (const response of group.responses) {
      let status = response.status;
      if (!Number.isInteger(status) || status < 100 || status > 599) {
        badStatus += 1;
        status = 200;
      }
      if (options.onePerStatus === true) {
        if (seen.has(status)) continue;
        seen.add(status);
      }
      const name = scenarioName({ ...response, status }, scenarios);
      const parsed = jsonBody(response.body);
      if (parsed.text === true) textBodies += 1;
      const headers = response.headers !== undefined && Object.keys(response.headers).length > 0 ? response.headers : undefined;
      const delayMs = response.delayMs !== undefined && response.delayMs > 0 ? Math.min(Math.round(response.delayMs), MAX_DELAY_MS) : undefined;
      const description = (response.name ?? '').trim().slice(0, 500);
      const scenario: Json = {
        status,
        ...(description === '' ? {} : { description }),
        ...(parsed.value === undefined || status === 204 || status === 304 ? {} : { body: parsed.value }),
        ...(headers === undefined ? {} : { headers }),
        ...(delayMs === undefined ? {} : { delayMs }),
      };
      scenarios[name] = scenario;
      if (chosen === undefined && status >= 200 && status < 300) {
        chosen = scenario;
        chosenHeaders = headers;
      }
    }
    if (group.responses.length === 0) noResponse += 1;

    let id = endpointId(method, path).slice(0, 190);
    const base = id;
    for (let n = 2; ids.has(id); n += 1) id = `${base}.${String(n)}`;
    const params = objectOf(group.params, true);
    const query = objectOf(group.query, false);
    const request = { ...(params === undefined ? {} : { params }), ...(query === undefined ? {} : { query }) };
    const summary = (first.summary ?? '').trim().slice(0, MAX_SUMMARY);
    const tags = [...new Set((first.tags ?? []).map((tag) => tag.trim().slice(0, MAX_TAG)).filter((tag) => tag !== ''))];
    const draft: Json = {
      id,
      type: 'static',
      method,
      path,
      ...(summary === '' ? {} : { summary }),
      ...(tags.length === 0 ? {} : { tags }),
      ...(first.bearer === true ? { auth: 'bearer' } : {}),
      status: (chosen?.status as number | undefined) ?? 200,
      ...(chosen === undefined ? (Object.keys(scenarios).length === 0 ? { body: {} } : {}) : chosen.body === undefined ? {} : { body: chosen.body }),
      ...(chosenHeaders === undefined ? {} : { headers: chosenHeaders }),
      ...(Object.keys(request).length === 0 ? {} : { request }),
      ...(Object.keys(scenarios).length === 0 ? {} : { scenarios }),
    };
    if (chosen === undefined && Object.keys(scenarios).length > 0) warnings.push(`${label} has no 2xx response; it answers 200 with no body until you pick a scenario.`);
    const checked = EndpointSchema.safeParse({ ...draft, importedFrom: 'x' });
    if (!checked.success) {
      const issue = checked.error.issues[0];
      warnings.push(`${label} was skipped: ${issue?.path.join('.') ?? 'endpoint'}: ${issue?.message ?? 'invalid'}`);
      continue;
    }
    ids.add(id);
    endpoints.push({ ...draft, importedFrom: fingerprint(draft) } as ImportedEndpoint);
  }
  if (noResponse > 0) warnings.push(`${String(noResponse)} endpoint${noResponse === 1 ? ' has' : 's have'} no saved response, so ${noResponse === 1 ? 'it answers' : 'they answer'} 200 with an empty object. Edit the answer, or save an example response in the collection and import it again.`);
  if (textBodies > 0) warnings.push(`${String(textBodies)} response${textBodies === 1 ? ' is' : 's are'} not JSON; ${textBodies === 1 ? 'it was' : 'they were'} imported without a body.`);
  if (badStatus > 0) warnings.push(`${String(badStatus)} response${badStatus === 1 ? ' has' : 's have'} no valid status code and answer${badStatus === 1 ? 's' : ''} 200.`);
  if (endpoints.length === 0 && drafts.length === 0) throw new DefinitionError(`This ${formatNoun(options.format)} has no requests to import.`);
  return {
    title: options.title === undefined || options.title.trim() === '' ? undefined : options.title.trim().slice(0, 100),
    basePath: options.basePath,
    format: options.format,
    hash: createHash('sha256').update(options.text).digest('hex'),
    endpoints,
    warnings: [...new Set(warnings)],
  };
}

const formatNoun = (format: ImportFormat): string => (format === 'har' ? 'HAR file' : format === 'curl' ? 'text' : format === 'mockoon' ? 'Mockoon environment' : 'collection');

/** Header pairs from `[{ key, value, disabled }]` (Postman, Mockoon) or `[{ name, value, enabled }]` (HAR, Bruno). */
export function headerPairs(list: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(list)) return out;
  for (const entry of list) {
    if (!isObject(entry) || entry.disabled === true || entry.enabled === false) continue;
    const name = typeof entry.key === 'string' ? entry.key : typeof entry.name === 'string' ? entry.name : undefined;
    if (name === undefined || name.trim() === '' || typeof entry.value !== 'string') continue;
    out[name.trim()] = entry.value;
  }
  return out;
}

/** Response headers that a mock should not copy: the body's own framing, and what a server or browser sets by itself. */
const DROPPED_HEADERS = /^(content-type|content-length|content-encoding|transfer-encoding|connection|keep-alive|date|server|vary|set-cookie|access-control-.*|strict-transport-security)$/i;

/** The headers of a response written for a mock, without the ones the engine sets itself. */
export function mockHeaders(headers: Record<string, string>): Record<string, string> | undefined {
  const kept = Object.fromEntries(Object.entries(headers).filter(([name]) => !DROPPED_HEADERS.test(name) && /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) && !/[\r\n]/.test(headers[name] ?? '')));
  return Object.keys(kept).length === 0 ? undefined : kept;
}

/** Whether headers sign in with a bearer token. */
export const hasBearer = (headers: Record<string, string>): boolean => Object.entries(headers).some(([name, value]) => name.toLowerCase() === 'authorization' && /^bearer\s/i.test(value.trim()));

/** Query parameter names of a URL's text (`?a=1&b`), without decoding errors stopping the import. */
export function queryNames(url: string): string[] {
  const start = url.indexOf('?');
  if (start < 0) return [];
  const end = url.indexOf('#', start);
  const names: string[] = [];
  for (const pair of url.slice(start + 1, end < 0 ? undefined : end).split('&')) {
    const raw = pair.split('=')[0] ?? '';
    if (raw === '') continue;
    let name = raw;
    try {
      name = decodeURIComponent(raw.replace(/\+/g, ' '));
    } catch {
      // keep the raw name
    }
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

export const isRecord = isObject;
