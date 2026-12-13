import type { RequestEntry } from '../api/types';
import { BRAND } from '../brand';
import { statusClass } from '../lib/requests';

/** Who served a request, as the Traffic list labels it. Recorded waits for H9, so the log cannot say it yet. */
export type Source = 'mock' | 'passthrough' | 'captured' | 'none';
export const SOURCES: readonly Source[] = ['mock', 'passthrough', 'captured', 'none'];
export const SOURCE_NAMES: Record<Source, string> = {
  mock: 'Mock',
  passthrough: 'Passthrough',
  captured: 'Captured',
  none: 'No route',
};

export type StatusGroup = 'all' | '2xx' | '3xx' | '4xx' | '5xx' | 'closed';
export const STATUS_GROUPS: readonly StatusGroup[] = ['all', '2xx', '3xx', '4xx', '5xx', 'closed'];

export interface TrafficFilters {
  source: Source | 'all';
  status: StatusGroup;
  /** Case-insensitive text looked for in the method and URL, the request headers and both bodies. */
  text: string;
  /** The start of one minute (epoch ms) picked on the last-hour line, or `null` for any time. */
  minute: number | null;
}
export const NO_TRAFFIC_FILTERS: TrafficFilters = { source: 'all', status: 'all', text: '', minute: null };

/** The engine writes this note as the request body of every request an `inbox` endpoint captured. */
const CAPTURED = /^\[\d+ bytes captured by the inbox\]$/;

/**
 * Who served the request: Passthrough when it went to the proxy target, Captured when an inbox endpoint kept it, No
 * route when no endpoint matched (a 404 or 405 with no scenario choice), and Mock for everything the backend answered.
 */
export function servedBy(entry: RequestEntry): Source {
  if (entry.proxied === true) return 'passthrough';
  if (typeof entry.req.body === 'string' && CAPTURED.test(entry.req.body)) return 'captured';
  if (entry.matchedBy === undefined && (entry.status === 404 || entry.status === 405)) return 'none';
  return 'mock';
}

/** A status of 0 means the connection closed without a response status. */
export function statusGroup(status: number): StatusGroup {
  return status === 0 ? 'closed' : statusClass(status);
}

export const isError = (entry: Pick<RequestEntry, 'status'>): boolean => entry.status === 0 || entry.status >= 400;

export const MINUTE = 60_000;
export const minuteOf = (iso: string): number => Math.floor(Date.parse(iso) / MINUTE) * MINUTE;

const text = (value: unknown): string => (value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value));

function searchable(entry: RequestEntry): string {
  return `${entry.method} ${entry.url}\n${text(entry.req.headers)}\n${text(entry.req.body)}\n${text(entry.res.body)}`.toLowerCase();
}

export function filterTraffic(entries: readonly RequestEntry[], filters: TrafficFilters): RequestEntry[] {
  const needle = filters.text.trim().toLowerCase();
  return entries.filter(
    (entry) =>
      (filters.source === 'all' || servedBy(entry) === filters.source) &&
      (filters.status === 'all' || statusGroup(entry.status) === filters.status) &&
      (filters.minute === null || minuteOf(entry.at) === filters.minute) &&
      (needle === '' || searchable(entry).includes(needle)),
  );
}

export interface MinuteBar {
  /** The minute's start, epoch ms. */
  start: number;
  total: number;
  errors: number;
}
export interface LastHour {
  bars: MinuteBar[];
  total: number;
  errors: number;
  /** The busiest minute, or `null` when the hour had no requests. */
  peak: MinuteBar | null;
}

/** Requests per minute over the sixty minutes ending with the current one, errors counted apart. */
export function lastHour(entries: readonly RequestEntry[], now: number): LastHour {
  const first = Math.floor(now / MINUTE) * MINUTE - 59 * MINUTE;
  const bars: MinuteBar[] = Array.from({ length: 60 }, (_, index) => ({ start: first + index * MINUTE, total: 0, errors: 0 }));
  for (const entry of entries) {
    const bar = bars[(minuteOf(entry.at) - first) / MINUTE];
    if (bar === undefined) continue;
    bar.total += 1;
    if (isError(entry)) bar.errors += 1;
  }
  let peak: MinuteBar | null = null;
  for (const bar of bars) if (bar.total > 0 && (peak === null || bar.total > peak.total)) peak = bar;
  return {
    bars,
    total: bars.reduce((sum, bar) => sum + bar.total, 0),
    errors: bars.reduce((sum, bar) => sum + bar.errors, 0),
    peak,
  };
}

/** A time as HH:MM on the local clock. */
export function clock(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** The last-hour line's words: "120 in the last hour · peak 64 at 22:31 · 9 errors". */
export function lastHourLine(hour: LastHour): string {
  if (hour.peak === null) return 'No requests in the last hour';
  const errors = `${String(hour.errors)} ${hour.errors === 1 ? 'error' : 'errors'}`;
  return `${String(hour.total)} in the last hour · peak ${String(hour.peak.total)} at ${clock(hour.peak.start)} · ${errors}`;
}

interface HarHeader {
  name: string;
  value: string;
}
const headerList = (headers: unknown): HarHeader[] =>
  typeof headers === 'object' && headers !== null
    ? Object.entries(headers).map(([name, value]) => ({ name, value: Array.isArray(value) ? value.join(', ') : String(value) }))
    : [];

/**
 * The entries as a HAR 1.2 file, oldest first. The engine has already hidden credentials, and it keeps no response
 * headers, so those lists are empty. `origin` makes the logged paths absolute, as HAR wants.
 */
export function toHar(entries: readonly RequestEntry[], origin: string): string {
  const log = {
    version: '1.2',
    creator: { name: BRAND.product.name, version: '1' },
    entries: entries.map((entry) => {
      const url = new URL(entry.url, origin);
      const body = text(entry.req.body);
      return {
        startedDateTime: entry.at,
        time: entry.ms,
        request: {
          method: entry.method,
          url: url.href,
          httpVersion: 'HTTP/1.1',
          cookies: [],
          headers: headerList(entry.req.headers),
          queryString: [...url.searchParams].map(([name, value]) => ({ name, value })),
          ...(body === '' ? {} : { postData: { mimeType: typeof entry.req.body === 'string' ? 'text/plain' : 'application/json', text: body } }),
          headersSize: -1,
          bodySize: -1,
        },
        response: {
          status: entry.status,
          statusText: '',
          httpVersion: 'HTTP/1.1',
          cookies: [],
          headers: [],
          content: { size: -1, mimeType: typeof entry.res.body === 'string' ? 'text/plain' : 'application/json', text: text(entry.res.body) },
          redirectURL: '',
          headersSize: -1,
          bodySize: -1,
        },
        cache: {},
        timings: { send: 0, wait: entry.ms, receive: 0 },
        comment: SOURCE_NAMES[servedBy(entry)],
      };
    }),
  };
  return `${JSON.stringify({ log }, null, 2)}\n`;
}
