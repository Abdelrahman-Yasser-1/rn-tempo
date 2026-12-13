import type { AppUser } from '../api/types';

/** A token issued from Users and tokens. It lives only in this screen's state: the engine keeps no copy. */
export type IssuedToken = Readonly<{ userId: number; username: string; token: string; issuedAt: number; expiresInMins: number }>;

const plural = (count: number, one: string, many = `${one}s`) => `${String(count)} ${count === 1 ? one : many}`;

/** The header line: `26 app users · 3 signed in now`. */
export function usersSummary(total: number | undefined, signedIn: number | undefined): string {
  return [total === undefined ? null : plural(total, 'app user'), signedIn === undefined ? null : `${String(signedIn)} signed in now`].filter((part) => part !== null).join(' · ');
}

/** A user's full name, or an empty string. */
export const fullName = (user: AppUser): string => `${user.firstName} ${user.lastName}`.trim();

/** A lifetime in words: `45 min`, `1 hour`, `2 h 30 min`, `3 days`. */
export function lifetime(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  if (whole < 60) return `${String(whole)} min`;
  if (whole < 60 * 24) {
    const hours = Math.floor(whole / 60);
    const rest = whole % 60;
    if (rest === 0) return plural(hours, 'hour');
    return `${String(hours)} h ${String(rest)} min`;
  }
  return plural(Math.round(whole / (60 * 24)), 'day');
}

/** How long until `expiresAt` (ms), as `expires in 52 min`; a time already past is `expired`. */
export function expiresIn(expiresAt: number, now: number): string {
  const minutes = (expiresAt - now) / 60_000;
  if (minutes <= 0) return 'expired';
  return `expires in ${minutes < 1 ? 'under a minute' : lifetime(Math.floor(minutes))}`;
}

/** A local clock time, `22:20`, for a time in ms. */
export function clock(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** A local date, `2026-12-13`, for an ISO time from the engine; the text as it is when it does not read as a time. */
export function day(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const date = new Date(ms);
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The token with its middle hidden, so it is not read over a shoulder: the first 4 and last 4 characters stay. */
export function maskToken(token: string): string {
  if (token.length <= 12) return '•'.repeat(token.length);
  return `${token.slice(0, 4)}${'•'.repeat(12)}${token.slice(-4)}`;
}

/** How much of the token's life is left, from 1 (just issued) to 0 (expired). */
export function lifeLeft(issued: IssuedToken, now: number): number {
  const total = issued.expiresInMins * 60_000;
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - (now - issued.issuedAt) / total));
}
