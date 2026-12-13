import type { Definition, EndpointDef, RequestEntry, RequestSchemas } from '../api/types';

/** One way a request broke the linked OpenAPI file, as Checks lists it (E5). */
export interface Violation {
  /** Unique in the list: the log entry's id and the issue's place in it. */
  key: string;
  entry: RequestEntry;
  /** Where in the request: `body $.cartId`, `header Idempotency-Key`, `query limit`, `path :id`. */
  where: string;
  problem: string;
}

/** What a route checks: its request schemas and the headers it marks required. */
export interface Checked {
  params: boolean;
  query: boolean;
  body: boolean;
  headers: string[];
}

/** What the route's request schemas check, or null when the route checks nothing (it is not in the linked file). */
export function checkedParts(endpoint: EndpointDef): Checked | null {
  if (endpoint.type !== 'static') return null;
  const request = endpoint.request;
  const checked: Checked = {
    params: request?.params !== undefined,
    query: request?.query !== undefined,
    body: request?.body !== undefined || request?.bodyRequired === true,
    headers: (request?.headers ?? []).filter((header) => header.required === true).map((header) => header.name),
  };
  return checked.params || checked.query || checked.body || checked.headers.length > 0 ? checked : null;
}

/** The checked parts in words: "path params, query, body and 2 required headers". */
export function checkedWords(checked: Checked): string {
  const parts = [
    ...(checked.params ? ['path params'] : []),
    ...(checked.query ? ['query'] : []),
    ...(checked.body ? ['body'] : []),
    ...(checked.headers.length === 0 ? [] : [checked.headers.length === 1 ? '1 required header' : `${String(checked.headers.length)} required headers`]),
  ];
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`;
}

type Mode = 'log' | 'reject';
const own = (value: RequestSchemas['invalidRequests']): Mode | null => (value === 'log' || value === 'reject' ? value : null);

/** What happens to a request that breaks the spec: the route's own settings, else the backend's, else `log`, as the engine decides. */
export function strictness(endpoint: EndpointDef, definition: Pick<Definition, 'invalidRequests' | 'missingHeaders'>): {
  schemas: Mode;
  headers: Mode;
  /** The route sets one of them itself, so it does not follow the backend. */
  ownSetting: boolean;
} {
  const request = endpoint.type === 'static' ? endpoint.request : undefined;
  const schemas = own(request?.invalidRequests);
  const headers = own(request?.missingHeaders);
  return {
    schemas: schemas ?? definition.invalidRequests ?? 'log',
    headers: headers ?? definition.missingHeaders ?? 'log',
    ownSetting: schemas !== null || headers !== null,
  };
}

/** The route with its strict setting changed: `reject` or `log` for both, or `inherit` to follow the backend again. */
export function withStrict(endpoint: EndpointDef, mode: Mode | 'inherit'): EndpointDef {
  if (endpoint.type !== 'static') return endpoint;
  return { ...endpoint, request: { ...endpoint.request, invalidRequests: mode, missingHeaders: mode } };
}

/** An engine issue path (`body.card.number`, `headers.Idempotency-Key`) the way the design writes it. */
export function whereOf(path: string): string {
  const [area = '', ...rest] = path.split('.');
  const tail = rest.join('.');
  if (area === 'body') return tail === '' ? 'body' : `body $.${tail}`;
  if (area === 'headers') return `header ${tail}`;
  if (area === 'params') return tail === '' ? 'path' : `path :${tail}`;
  if (area === 'query') return tail === '' ? 'query' : `query ${tail}`;
  return path;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isIssue = (value: unknown): value is { path: string; message: string } =>
  isObject(value) && typeof value.path === 'string' && typeof value.message === 'string';

/** The issues of a 400 the engine sent for a broken request (strict): a problem body with `errors`. */
function refusedIssues(entry: RequestEntry): { path: string; message: string }[] {
  if (entry.status !== 400) return [];
  const type = Object.entries(entry.res.headers ?? {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
  if (!type.includes('problem+json') || !isObject(entry.res.body)) return [];
  const errors = entry.res.body.errors;
  return Array.isArray(errors) ? errors.filter(isIssue) : [];
}

/** Every way a logged request broke the spec: the issues it was let through with, the required headers it left out, or why it got 400. */
export function violationsOf(entry: RequestEntry): Violation[] {
  const issues = [
    ...(entry.missingHeaders ?? []).map((name) => ({ path: `headers.${name}`, message: 'This header is required.' })),
    ...(entry.requestIssues ?? []),
    ...refusedIssues(entry),
  ];
  return issues.map((issue, index) => ({ key: `${String(entry.id)}:${String(index)}`, entry, where: whereOf(issue.path), problem: issue.message }));
}
