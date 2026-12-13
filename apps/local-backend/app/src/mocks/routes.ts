import type { Definition, EndpointDef, EndpointStat } from '../api/types';

/** The kinds as the Mocks list names them. */
export const KIND_LABELS: Record<EndpointDef['type'], string> = {
  crud: 'Collection',
  static: 'Fixed response',
  auth: 'Sign-in',
  users: 'Users',
  upload: 'File upload',
  download: 'File download',
  handler: 'Custom code',
  graphql: 'GraphQL',
  websocket: 'WebSocket',
  sse: 'Server events',
};

/** Kinds that hold a connection open: they have Live or Query instead of Try it, so no Send. */
export const isLive = (endpoint: EndpointDef): boolean =>
  endpoint.type === 'sse' || endpoint.type === 'websocket' || endpoint.type === 'graphql';

/** The full address of an endpoint: the backend's origin, its base path, then the endpoint path. */
export function endpointUrl(origin: string, definition: Readonly<Record<string, unknown>>, path: string): string {
  const basePath = typeof definition.basePath === 'string' ? definition.basePath : '';
  const joined = `${basePath}${path === '/' ? '' : path}`;
  return `${origin.replace(/\/+$/, '')}${joined === '' ? '/' : joined}`;
}

/** A shell word in single quotes, for a cURL command. */
export const quote = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

/** A cURL command for an endpoint: its method, address, the sign-in header it needs and its example body. */
export function curlFor(endpoint: EndpointDef, url: string): string {
  const parts = ['curl'];
  if (endpoint.method !== 'GET') parts.push('-X', endpoint.method);
  parts.push(quote(url));
  if (endpoint.auth === 'bearer') parts.push('-H', quote('Authorization: Bearer <token>'));
  for (const header of endpoint.type === 'static' ? (endpoint.request?.headers ?? []) : []) {
    if (header.required === true && header.name.toLowerCase() !== 'authorization')
      parts.push('-H', quote(`${header.name}: ${header.example ?? ''}`));
  }
  const example = endpoint.type === 'static' ? endpoint.request?.example : undefined;
  if (example !== undefined) parts.push('-H', quote('Content-Type: application/json'), '--data', quote(JSON.stringify(example)));
  return parts.join(' ');
}

const OPENAPI_FORMATS = new Set(['openapi-3.0', 'openapi-3.1', 'swagger-2.0']);

/** The file name of the newest OpenAPI or Swagger file imported into the backend, if any. */
export function linkedSpec(definition: Pick<Definition, 'imports'>): string | null {
  const found = (definition.imports ?? []).filter((item) => OPENAPI_FORMATS.has(item.format)).at(-1);
  if (found === undefined) return null;
  const name = found.source.split(/[/\\]/).filter((part) => part !== '').at(-1);
  return name ?? found.source;
}

/** The hit count and last status of an endpoint, from the engine's stats. */
export function statFor(stats: readonly EndpointStat[] | undefined, id: string): { hits: number; last: number | null } {
  const found = stats?.find((entry) => entry.id === id);
  return { hits: found?.count ?? 0, last: found === undefined || found.count === 0 ? null : (found.lastStatus ?? null) };
}

/** The status family a status belongs to, for its colour: ok, warn (4xx) or bad (5xx and a dropped connection). */
export function statusTone(status: number): 'ok' | 'warn' | 'bad' {
  if (status === 0 || status >= 500) return 'bad';
  if (status >= 400) return 'warn';
  return 'ok';
}
