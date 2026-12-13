import type { RequestExpectation } from '../api/admin-api.gen';
import { readText } from '../lib/jsonForm';

export const EXPECT_METHODS = ['', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'WS'] as const;
export type ExpectMethod = (typeof EXPECT_METHODS)[number];
export type Times = 'any' | 'exactly' | 'atLeast' | 'atMost' | 'never';
export const TIMES_LABELS: Record<Times, string> = { any: 'at least once', exactly: 'exactly', atLeast: 'at least', atMost: 'at most', never: 'never' };

/** One expected request as the page keeps it, typed text until checked. */
export interface ExpectationRow {
  key: string;
  method: ExpectMethod;
  /** The path, with `:name` and a final `*`; a `?query` part becomes query values that must be present. */
  path: string;
  times: Times;
  count: string;
  /** Part of the JSON body that must match, or empty. */
  body: string;
}

let counter = 0;
export function emptyExpectation(): ExpectationRow {
  counter += 1;
  return { key: `expect:${String(counter)}`, method: '', path: '', times: 'any', count: '1', body: '' };
}

const MAX_COUNT = 100_000;
const countOf = (text: string): number | null => (/^\d{1,6}$/.test(text.trim()) && Number(text) <= MAX_COUNT ? Number(text) : null);
export const needsCount = (times: Times): boolean => times === 'exactly' || times === 'atLeast' || times === 'atMost';

/** The first row the engine would refuse, in words, or null. Rows with an empty path are left out. */
export function expectationProblem(rows: readonly ExpectationRow[]): string | null {
  for (const [index, row] of rows.entries()) {
    const n = String(index + 1);
    if (row.path.trim() === '') continue;
    if (!row.path.trim().startsWith('/')) return `Expected request ${n}: a path starts with /.`;
    if (needsCount(row.times) && countOf(row.count) === null) return `Expected request ${n}: the count is a whole number from 0 to ${String(MAX_COUNT)}.`;
    const body = readText(row.body);
    if (!body.ok) return `Expected request ${n}: the body is not valid JSON: ${body.message}`;
  }
  return null;
}

/** The expectations as the engine and the CLI's file take them. Call only when `expectationProblem` found nothing. */
export function expectationsOf(rows: readonly ExpectationRow[], since?: string): RequestExpectation[] {
  return rows
    .filter((row) => row.path.trim() !== '')
    .map((row) => {
      const [path = '', search = ''] = row.path.trim().split(/\?(.*)/s);
      const query = Object.fromEntries(new URLSearchParams(search));
      const body = readText(row.body);
      const count = countOf(row.count) ?? 0;
      const counted = row.times === 'exactly' ? count : row.times === 'atLeast' ? { min: count } : row.times === 'atMost' ? { max: count } : row.times === 'never' ? 0 : undefined;
      return {
        ...(row.method === '' ? {} : { method: row.method }),
        path,
        ...(Object.keys(query).length === 0 ? {} : { query }),
        ...(body.ok && body.value !== undefined ? { body: body.value } : {}),
        ...(counted === undefined ? {} : { count: counted }),
        ...(since === undefined ? {} : { since }),
      };
    });
}
