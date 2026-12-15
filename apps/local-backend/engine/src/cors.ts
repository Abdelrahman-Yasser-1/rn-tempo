import type { IncomingHttpHeaders } from 'node:http';

import type { Cors } from './schema.ts';

const DEFAULT_REQUEST_HEADERS = ['content-type', 'authorization', 'accept', 'x-tempo-scenario', 'x-tempo-test-mode', 'x-tempo-test-delays', 'x-tempo-test-faults', 'x-tempo-access-key', 'x-tempo-csrf', 'x-tempo-share-key'];
/** The rules for the share link's own origin when the backend has no `cors` setting: the schema's defaults. */
const SHARE_CORS: Cors = { origins: '*', methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], credentials: false, maxAge: 600 };
const DEFAULT_EXPOSED = ['retry-after', 'ratelimit', 'ratelimit-limit', 'ratelimit-remaining', 'ratelimit-reset', 'ratelimit-policy'];

export interface CorsResult {
  /** Headers to add to the answer (empty when the request is not cross-origin or its origin is not allowed). */
  headers: Record<string, string>;
  /** An `OPTIONS` request that asks permission (`Access-Control-Request-Method`): answer 204 with these headers and stop. */
  preflight: boolean;
  blocked?: boolean;
}

const one = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/**
 * The CORS headers of one request. Without a `cors` setting nothing is added (the backend's long-standing behaviour: a
 * browser app on another origin is blocked). An origin list reflects the matching origin and says `Vary: Origin`; `*` never
 * goes with credentials (the schema refuses that combination).
 */
export function corsFor(cors: Cors | undefined, method: string, headers: IncomingHttpHeaders, extraOrigins: readonly string[] = []): CorsResult {
  const none: CorsResult = { headers: {}, preflight: false };
  const origin = one(headers.origin);
  if (origin === undefined) return none;
  // The backend's share link counts as an allowed origin (ADR-019), with or without a `cors` setting.
  if (extraOrigins.includes(origin)) return corsFor({ ...(cors ?? SHARE_CORS), origins: [origin] }, method, headers);
  const preflight = method === 'OPTIONS' && one(headers['access-control-request-method']) !== undefined;
  if (cors === undefined) return { ...none, preflight, blocked: preflight };
  const allowed = cors.origins === '*' || cors.origins.some((rule) => originMatches(rule, origin));
  if (!allowed) return { headers: { vary: 'Origin' }, preflight, blocked: preflight };
  const out: Record<string, string> = {
    'access-control-allow-origin': cors.origins === '*' ? '*' : origin,
    ...(cors.origins === '*' ? {} : { vary: 'Origin' }),
    ...(cors.credentials ? { 'access-control-allow-credentials': 'true' } : {}),
  };
  if (preflight) {
    out['access-control-allow-methods'] = cors.methods.join(', ');
    out['access-control-allow-headers'] = (cors.headers ?? DEFAULT_REQUEST_HEADERS).join(', ');
    out['access-control-max-age'] = String(cors.maxAge);
  } else {
    out['access-control-expose-headers'] = (cors.exposeHeaders ?? DEFAULT_EXPOSED).join(', ');
  }
  return { headers: out, preflight };
}

/** A wildcard is allowed only for the port, never for the host or scheme. */
export function originMatches(rule: string, origin: string): boolean {
  if (rule === origin) return true;
  if (!rule.endsWith(':*')) return false;
  try {
    const parsed = new URL(origin);
    return parsed.origin === origin && `${parsed.protocol}//${parsed.hostname}` === rule.slice(0, -2);
  } catch { return false; }
}
