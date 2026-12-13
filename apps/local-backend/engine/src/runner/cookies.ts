import { randomBytes } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RunnerCookie } from '../shared/admin-api.ts';

/** The runner's cookie jar, in `.data` (local, never in the project or a snapshot). */
export const COOKIES_FILE = 'runner-cookies.json';
/** The most cookies kept; the ones used longest ago go first. */
export const MAX_COOKIES = 300;
/** The most cookies kept for one domain, as browsers keep about 50. */
export const MAX_COOKIES_PER_DOMAIN = 50;
const MAX_COOKIE_BYTES = 4096;
const MAX_FILE_BYTES = 1024 * 1024;

type Stored = RunnerCookie & { lastUsed: number };

const IP = /^(\d{1,3}\.){3}\d{1,3}$|^\[?[0-9a-f:]+\]?$/i;

/** Whether `host` is `domain` or a subdomain of it (RFC 6265 domain-match). An IP address only matches itself. */
export function domainMatch(host: string, domain: string): boolean {
  const h = host.toLowerCase();
  const d = domain.toLowerCase();
  if (h === d) return true;
  return !IP.test(h) && h.endsWith(`.${d}`);
}

/** Whether a request path is within a cookie's path (RFC 6265 path-match). */
export function pathMatch(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true;
  if (!requestPath.startsWith(cookiePath)) return false;
  return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/';
}

/** The default path of a cookie set by a URL with no Path: the URL's path up to its last `/`. */
function defaultPath(url: URL): string {
  const path = url.pathname;
  if (!path.startsWith('/')) return '/';
  const last = path.lastIndexOf('/');
  return last <= 0 ? '/' : path.slice(0, last);
}

/**
 * Reads one Set-Cookie header sent by `url`, as RFC 6265 does, or returns undefined when it must be ignored: no name,
 * a Domain the URL's host does not match (or one with no dot, such as `com`), or `Secure` from a plain http URL.
 * Max-Age wins over Expires. A cookie whose expiry has passed comes back with `expires` in the past, so it removes one.
 */
export function parseSetCookie(header: string, url: URL, now: number): RunnerCookie | undefined {
  if (header.length > MAX_COOKIE_BYTES) return undefined;
  const [pair = '', ...attributes] = header.split(';');
  const equals = pair.indexOf('=');
  if (equals < 0) return undefined;
  const name = pair.slice(0, equals).trim();
  const value = pair.slice(equals + 1).trim();
  if (name === '') return undefined;
  const host = url.hostname.toLowerCase();
  let domain: string | undefined;
  let path: string | undefined;
  let expires: number | undefined;
  let maxAge: number | undefined;
  let secure = false;
  let httpOnly = false;
  let sameSite: RunnerCookie['sameSite'];
  for (const attribute of attributes) {
    const at = attribute.indexOf('=');
    const key = (at < 0 ? attribute : attribute.slice(0, at)).trim().toLowerCase();
    const raw = at < 0 ? '' : attribute.slice(at + 1).trim();
    if (key === 'domain' && raw !== '') domain = raw.replace(/^\./, '').toLowerCase();
    else if (key === 'path' && raw.startsWith('/')) path = raw;
    else if (key === 'expires') {
      const time = Date.parse(raw);
      if (Number.isFinite(time)) expires = time;
    } else if (key === 'max-age' && /^-?\d+$/.test(raw)) maxAge = Number(raw);
    else if (key === 'secure') secure = true;
    else if (key === 'httponly') httpOnly = true;
    else if (key === 'samesite') {
      const lower = raw.toLowerCase();
      sameSite = lower === 'strict' ? 'Strict' : lower === 'none' ? 'None' : 'Lax';
    }
  }
  if (domain !== undefined) {
    if (!domainMatch(host, domain)) return undefined;
    if (!domain.includes('.') && domain !== host) return undefined;
  }
  if (secure && url.protocol !== 'https:' && host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]') return undefined;
  if (maxAge !== undefined) expires = maxAge <= 0 ? 0 : now + maxAge * 1000;
  return {
    name,
    value,
    domain: domain ?? host,
    hostOnly: domain === undefined,
    path: path ?? defaultPath(url),
    ...(expires === undefined ? {} : { expires: new Date(expires).toISOString() }),
    secure,
    httpOnly,
    ...(sameSite === undefined ? {} : { sameSite }),
  };
}

const expiresAt = (cookie: RunnerCookie): number => (cookie.expires === undefined ? Number.POSITIVE_INFINITY : Date.parse(cookie.expires));
const same = (a: RunnerCookie, b: Pick<RunnerCookie, 'name' | 'domain' | 'path'>): boolean => a.name === b.name && a.domain === b.domain && a.path === b.path;

/**
 * The runner's cookie jar: cookies the servers set, sent back to them on later requests, as a browser would. It is one
 * jar for the backend, kept in `.data/runner-cookies.json` on a local engine. Session cookies (no expiry) are kept too,
 * until the jar is cleared, since the runner has no browser session to end.
 */
export class CookieJar {
  private cookies: Stored[];
  private readonly path: string | undefined;
  private readonly clock: () => number;

  constructor(path?: string, clock: () => number = Date.now) {
    this.path = path;
    this.clock = clock;
    this.cookies = path === undefined ? [] : load(path);
  }

  /** The cookies kept, live ones only, by domain, then path, then name. */
  list(): RunnerCookie[] {
    this.dropExpired();
    return this.cookies
      .map(({ lastUsed: _lastUsed, ...cookie }) => cookie)
      .sort((a, b) => a.domain.localeCompare(b.domain) || a.path.localeCompare(b.path) || a.name.localeCompare(b.name));
  }

  /** Keeps the cookies of a response's Set-Cookie headers, sent by `url`. Returns how many it took. */
  store(setCookies: readonly string[], url: URL): number {
    const now = this.clock();
    let taken = 0;
    for (const header of setCookies) {
      const cookie = parseSetCookie(header, url, now);
      if (cookie === undefined) continue;
      taken += 1;
      // A replaced cookie keeps its place, so cookies of the same path go out in the order they were first set.
      const at = this.cookies.findIndex((item) => same(item, cookie));
      if (expiresAt(cookie) <= now) {
        if (at >= 0) this.cookies.splice(at, 1);
      } else if (at >= 0) this.cookies[at] = { ...cookie, lastUsed: now };
      else this.cookies.push({ ...cookie, lastUsed: now });
    }
    if (taken > 0) {
      this.trim();
      this.save();
    }
    return taken;
  }

  /** The Cookie header for a request to `url`: longer paths first, as RFC 6265 asks, or undefined when none match. */
  header(url: URL): string | undefined {
    this.dropExpired();
    const now = this.clock();
    const host = url.hostname.toLowerCase();
    const secure = url.protocol === 'https:';
    const matching = this.cookies.filter(
      (cookie) => (cookie.hostOnly ? cookie.domain === host : domainMatch(host, cookie.domain)) && pathMatch(url.pathname || '/', cookie.path) && (!cookie.secure || secure || host === 'localhost' || host === '127.0.0.1' || host === '[::1]'),
    );
    if (matching.length === 0) return undefined;
    for (const cookie of matching) cookie.lastUsed = now;
    return matching
      .sort((a, b) => b.path.length - a.path.length) // stable: same-length paths keep the order they were set
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join('; ');
  }

  /** Removes the cookies that match: all of them, a domain's, or one by its domain, path and name. Returns how many. */
  remove(filter: { domain?: string; path?: string; name?: string } = {}): number {
    const before = this.cookies.length;
    this.cookies = this.cookies.filter((cookie) => !((filter.domain === undefined || cookie.domain === filter.domain.toLowerCase()) && (filter.path === undefined || cookie.path === filter.path) && (filter.name === undefined || cookie.name === filter.name)));
    const removed = before - this.cookies.length;
    if (removed > 0) this.save();
    return removed;
  }

  private dropExpired(): void {
    const now = this.clock();
    const before = this.cookies.length;
    this.cookies = this.cookies.filter((cookie) => expiresAt(cookie) > now);
    if (this.cookies.length !== before) this.save();
  }

  private trim(): void {
    const byDomain = new Map<string, Stored[]>();
    for (const cookie of this.cookies) byDomain.set(cookie.domain, [...(byDomain.get(cookie.domain) ?? []), cookie]);
    const dropped = new Set<Stored>();
    for (const list of byDomain.values()) for (const cookie of list.sort((a, b) => a.lastUsed - b.lastUsed).slice(0, Math.max(0, list.length - MAX_COOKIES_PER_DOMAIN))) dropped.add(cookie);
    this.cookies = this.cookies.filter((cookie) => !dropped.has(cookie));
    if (this.cookies.length > MAX_COOKIES) this.cookies = this.cookies.sort((a, b) => b.lastUsed - a.lastUsed).slice(0, MAX_COOKIES);
  }

  private save(): void {
    if (this.path === undefined) return;
    if (this.cookies.length === 0) {
      if (kindOf(this.path) === 'file') rmSync(this.path);
      return;
    }
    const temp = `${this.path}.${randomBytes(8).toString('hex')}.tmp`;
    writeFileSync(temp, `${JSON.stringify(this.cookies)}\n`, { mode: 0o600, flag: 'wx' }); // `wx`: never follows a planted link
    renameSync(temp, this.path);
  }
}

/** The jar of a backend's data folder. */
export const cookieJarIn = (dataDir: string): CookieJar => new CookieJar(join(dataDir, COOKIES_FILE));

function kindOf(path: string): 'file' | 'link' | 'other' | 'none' {
  try {
    const stat = lstatSync(path);
    return stat.isSymbolicLink() ? 'link' : stat.isFile() ? 'file' : 'other';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'none';
    throw error;
  }
}

const isStored = (value: unknown): value is Stored => {
  if (typeof value !== 'object' || value === null) return false;
  const cookie = value as Partial<Stored>;
  return (
    typeof cookie.name === 'string' &&
    typeof cookie.value === 'string' &&
    typeof cookie.domain === 'string' &&
    typeof cookie.path === 'string' &&
    typeof cookie.hostOnly === 'boolean' &&
    typeof cookie.secure === 'boolean' &&
    typeof cookie.httpOnly === 'boolean' &&
    typeof cookie.lastUsed === 'number' &&
    (cookie.expires === undefined || typeof cookie.expires === 'string')
  );
};

/** Reads the jar's file without following a link; anything unreadable starts an empty jar. */
function load(path: string): Stored[] {
  if (kindOf(path) !== 'file') return [];
  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      if (fstatSync(fd).size > MAX_FILE_BYTES) return [];
      const parsed: unknown = JSON.parse(readFileSync(fd, 'utf8'));
      return Array.isArray(parsed) ? parsed.filter(isStored).slice(0, MAX_COOKIES) : [];
    } finally {
      closeSync(fd);
    }
  } catch {
    return [];
  }
}
