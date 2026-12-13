import { mountPath } from '../router.ts';
import type { Backend } from '../schema.ts';
import type { RunnerRequest, RunnerResponse } from '../shared/admin-api.ts';

/** The sign-in steps whose answer changes the `Local` environment's `{{token}}`. */
export type TokenAction = 'login' | 'refresh' | 'logout';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** The same server, written as 127.0.0.1, localhost or [::1] alike. */
export function sameServer(url: URL, base: URL): boolean {
  if (url.protocol !== base.protocol || url.port !== base.port) return false;
  if (url.hostname === base.hostname) return true;
  return LOOPBACK.has(url.hostname) && LOOPBACK.has(base.hostname);
}

export const trimSlash = (path: string): string => (path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path);

/**
 * Which of this backend's sign-in endpoints (`login`, `refresh` or `logout`) a sent request reached, or undefined.
 * `baseUrl` is the `Local` environment's address; the request must go to it, with the endpoint's method and path.
 */
export function tokenActionOf(definition: Pick<Backend, 'basePath' | 'endpoints'>, request: Pick<RunnerRequest, 'method' | 'url'>, baseUrl: string): TokenAction | undefined {
  let url: URL;
  let base: URL;
  try {
    url = new URL(request.url);
    base = new URL(baseUrl);
  } catch {
    return undefined;
  }
  if (!sameServer(url, base)) return undefined;
  const path = trimSlash(url.pathname);
  const prefix = trimSlash(base.pathname) === '/' ? '' : trimSlash(base.pathname);
  for (const endpoint of definition.endpoints) {
    if (endpoint.type !== 'auth' || (endpoint.action !== 'login' && endpoint.action !== 'refresh' && endpoint.action !== 'logout')) continue;
    if (endpoint.method !== request.method.toUpperCase()) continue;
    if (trimSlash(`${prefix}${mountPath(definition.basePath, endpoint.path)}`) === path) return endpoint.action;
  }
  return undefined;
}

/** The tokens a sign-in answered with: a JSON body's `accessToken` (or `token`) and `refreshToken`. */
export function tokensOf(response: Pick<RunnerResponse, 'status' | 'encoding' | 'body' | 'truncated'>): { token: string; refreshToken?: string } | undefined {
  if (response.status < 200 || response.status >= 300 || response.encoding !== 'utf8' || response.truncated) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(response.body);
  } catch {
    return undefined;
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return undefined;
  const body = json as Record<string, unknown>;
  const token = typeof body.accessToken === 'string' ? body.accessToken : typeof body.token === 'string' ? body.token : undefined;
  if (token === undefined || token === '' || token.length > 10_000) return undefined;
  const refresh = body.refreshToken;
  return typeof refresh === 'string' && refresh !== '' && refresh.length <= 10_000 ? { token, refreshToken: refresh } : { token };
}
