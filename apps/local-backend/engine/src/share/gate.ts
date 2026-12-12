import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';
import { isIP } from 'node:net';

export const SHARE_KEY_HEADER = 'x-tempo-share-key';
export const SHARE_COOKIE = 'tempo_share';
export const SHARE_KEY_QUERY = 'key';

/** The `/__` paths a share serves: the health check and the API docs. Everything else under `/__` stays closed. */
const OPEN_INTERNAL = new Set(['__health', '__docs']);

/** True when the path belongs to the public API: never `/__admin`, `/mcp` or another internal path (ADR-019). */
export function isSharedPath(rawPath: string): boolean {
  let path = rawPath;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return false;
  }
  const first = path.split('/').find((part) => part !== '') ?? '';
  if (first.toLowerCase() === 'mcp') return false;
  if (first.startsWith('__')) return OPEN_INTERNAL.has(first);
  return true;
}

/** Compares two keys in constant time, whatever their lengths. */
export function sameKey(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

const one = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

/** The share cookie's value, when the request carries one. */
export function cookieKey(header: string | string[] | undefined): string | undefined {
  const text = Array.isArray(header) ? header.join('; ') : header;
  if (text === undefined) return undefined;
  for (const part of text.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SHARE_COOKIE) return rest.join('=');
  }
  return undefined;
}

/** The cookie header without the share cookie, so the backend's own endpoints never see it. */
export function withoutShareCookie(header: string | string[] | undefined): string | undefined {
  const text = Array.isArray(header) ? header.join('; ') : header;
  if (text === undefined) return undefined;
  const kept = text
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '' && part.split('=')[0] !== SHARE_COOKIE);
  return kept.length === 0 ? undefined : kept.join('; ');
}

export type KeySource = 'header' | 'query' | 'cookie';

/** Where the request's share key came from, and the key itself. */
export function keyOf(req: IncomingMessage, query: URLSearchParams): { key: string; source: KeySource } | undefined {
  const header = one(req.headers[SHARE_KEY_HEADER]);
  if (header !== undefined && header !== '') return { key: header, source: 'header' };
  const fromQuery = query.get(SHARE_KEY_QUERY);
  if (fromQuery !== null && fromQuery !== '') return { key: fromQuery, source: 'query' };
  const fromCookie = cookieKey(req.headers.cookie);
  if (fromCookie !== undefined && fromCookie !== '') return { key: fromCookie, source: 'cookie' };
  return undefined;
}

/** The client's address as Cloudflare saw it, when the tunnel passed one on; else the socket's. */
export function clientIp(req: IncomingMessage): string {
  const forwarded = one(req.headers['cf-connecting-ip'])?.trim();
  if (forwarded !== undefined && isIP(forwarded) !== 0) return forwarded;
  return req.socket.remoteAddress ?? 'unknown';
}

/**
 * Adds a `Set-Cookie` value to whatever the response sends, even when the endpoint sets cookies of its own: the
 * engine passes those to `writeHead`, which would otherwise replace this one.
 */
export function addCookie(res: ServerResponse, cookie: string): void {
  res.setHeader('set-cookie', cookie);
  const writeHead = res.writeHead.bind(res) as (status: number, headers?: OutgoingHttpHeaders) => ServerResponse;
  const patched = (status: number, headers?: OutgoingHttpHeaders): ServerResponse => {
    const own = headers?.['set-cookie'];
    if (headers !== undefined && own !== undefined) headers['set-cookie'] = [...(Array.isArray(own) ? own : [String(own)]), cookie];
    return writeHead(status, headers);
  };
  res.writeHead = patched as ServerResponse['writeHead'];
}
