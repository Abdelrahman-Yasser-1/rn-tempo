/**
 * Request checks ("Expect requests", T17.H3): did the app send the requests it should have? A check names a method, a path
 * pattern, query values, part of a JSON body, how many times and a time window, and is answered from the request log. The
 * same function serves the admin API, the test kit and the CLI's `expect` command, so the three can never disagree.
 *
 * The log is redacted before anything reads it, so a password or a token in a body reads `[redacted]` and cannot be
 * matched; check the other fields of such a body.
 */

import type { ExpectationReport, ExpectationResult, NearMiss, RequestExpectation } from './admin-api.ts';

export type { ExpectationReport, ExpectationResult, NearMiss, RequestExpectation };

/** The part of a request log entry a check reads. */
export interface CheckableRequest {
  id: number;
  at: string;
  method: string;
  url: string;
  req: { body?: unknown; truncated?: true };
}

const MAX_NEAR_MISSES = 3;

const trimSlash = (path: string): string => (path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path);

const decode = (segment: string): string => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

/** Whether a request path matches a pattern with `:name` segments and a final `*`. */
export function pathMatches(pattern: string, path: string): boolean {
  const want = trimSlash(pattern).split('/');
  const have = trimSlash(path).split('/').map(decode);
  for (let index = 0; index < want.length; index += 1) {
    const part = want[index] ?? '';
    if (part === '*' && index === want.length - 1) return have.length > index && have.slice(index).join('/') !== '';
    const segment = have[index];
    if (segment === undefined) return false;
    if (part.startsWith(':') && part.length > 1) {
      if (segment === '') return false;
      continue;
    }
    if (decode(part) !== segment) return false;
  }
  return have.length === want.length;
}

const brief = (value: unknown): string => {
  const text = JSON.stringify(value);
  return text === undefined ? String(value) : text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

/** Where `actual` stops matching the partial `expected`, as `body.items[0].sku was "a", expected "b"`, or undefined when it matches. */
export function bodyMismatch(expected: unknown, actual: unknown, at = 'body'): string | undefined {
  if (expected !== null && typeof expected === 'object') {
    if (Array.isArray(expected)) {
      if (!Array.isArray(actual)) return `${at} was ${brief(actual)}, expected a list`;
      if (actual.length !== expected.length) return `${at} had ${String(actual.length)} items, expected ${String(expected.length)}`;
      for (let index = 0; index < expected.length; index += 1) {
        const miss = bodyMismatch(expected[index], actual[index], `${at}[${String(index)}]`);
        if (miss !== undefined) return miss;
      }
      return undefined;
    }
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) return `${at} was ${brief(actual)}, expected an object`;
    for (const [key, value] of Object.entries(expected)) {
      if (!Object.hasOwn(actual, key)) return `${at}.${key} was missing`;
      const miss = bodyMismatch(value, (actual as Record<string, unknown>)[key], `${at}.${key}`);
      if (miss !== undefined) return miss;
    }
    return undefined;
  }
  return Object.is(expected, actual) ? undefined : `${at} was ${brief(actual)}, expected ${brief(expected)}`;
}

const bounds = (count: RequestExpectation['count']): { min: number; max: number } => {
  if (typeof count === 'number') return { min: count, max: count };
  if (count === undefined) return { min: 1, max: Number.POSITIVE_INFINITY };
  return { min: count.min ?? 0, max: count.max ?? Number.POSITIVE_INFINITY };
};

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${String(n)} times`);

/** `exactly once`, `at least twice`, `from 1 to 3 times`, `never`. */
function countWords(count: RequestExpectation['count']): string {
  const { min, max } = bounds(count);
  if (max === 0) return 'never';
  if (min === max) return `exactly ${times(min)}`;
  if (max === Number.POSITIVE_INFINITY) return `at least ${times(min)}`;
  if (min === 0) return `at most ${times(max)}`;
  return `from ${String(min)} to ${String(max)} times`;
}

/** The expectation in words, for results and failure messages. */
export function describeExpectation(expectation: RequestExpectation): string {
  const parts = [`${expectation.method?.toUpperCase() ?? 'any method'} ${expectation.path}`];
  const query = Object.entries(expectation.query ?? {});
  if (query.length > 0) parts.push(`with ${query.map(([key, value]) => `${key}=${value}`).join('&')}`);
  if (expectation.body !== undefined) parts.push(`with a body matching ${brief(expectation.body)}`);
  if (expectation.since !== undefined) parts.push(`since ${expectation.since}`);
  if (expectation.until !== undefined) parts.push(`until ${expectation.until}`);
  return `${parts.join(' ')}, ${countWords(expectation.count)}`;
}

/** Why a request on the expected path did not match, or undefined when it did. */
function missOf(expectation: RequestExpectation, request: CheckableRequest, query: URLSearchParams): string | undefined {
  if (expectation.method !== undefined && request.method.toUpperCase() !== expectation.method.toUpperCase()) return `method was ${request.method}`;
  for (const [key, value] of Object.entries(expectation.query ?? {})) {
    const actual = query.get(key);
    if (actual === null) return `query ${key} was missing`;
    if (actual !== value) return `query ${key} was ${brief(actual)}, expected ${brief(value)}`;
  }
  if (expectation.body === undefined) return undefined;
  if (request.req.truncated === true) return 'body was too large to compare';
  return bodyMismatch(expectation.body, request.req.body);
}

const timeOf = (iso: string | undefined): number | undefined => (iso === undefined ? undefined : Date.parse(iso));

/** Checks one expectation against requests (oldest first). */
export function checkExpectation(requests: readonly CheckableRequest[], expectation: RequestExpectation): ExpectationResult {
  const since = timeOf(expectation.since);
  const until = timeOf(expectation.until);
  const matched: number[] = [];
  const misses: NearMiss[] = [];
  for (const request of requests) {
    const at = Date.parse(request.at);
    if (since !== undefined && at < since) continue;
    if (until !== undefined && at >= until) continue;
    const mark = request.url.indexOf('?');
    const path = mark < 0 ? request.url : request.url.slice(0, mark);
    if (!pathMatches(expectation.path, path)) continue;
    const reason = missOf(expectation, request, new URLSearchParams(mark < 0 ? '' : request.url.slice(mark + 1)));
    if (reason === undefined) matched.push(request.id);
    else misses.push({ id: request.id, method: request.method, url: request.url, reason });
  }
  const { min, max } = bounds(expectation.count);
  const ok = matched.length >= min && matched.length <= max;
  const name = expectation.name ?? `${expectation.method?.toUpperCase() ?? '*'} ${expectation.path}`;
  const expected = describeExpectation(expectation);
  const found = matched.length === 0 ? 'none matched' : `${String(matched.length)} matched`;
  const nearMisses = ok ? [] : misses.slice(-MAX_NEAR_MISSES).reverse();
  const closest = nearMisses[0];
  const message = ok ? 'ok' : `Expected ${expected}, but ${found}${closest === undefined ? '' : ` (closest: request ${String(closest.id)}, ${closest.reason})`}.`;
  return { name, ok, expected, found: matched.length, requestIds: matched, nearMisses, message };
}

/** Checks a list of expectations. `ok` when every one is. */
export function checkExpectations(requests: readonly CheckableRequest[], expectations: readonly RequestExpectation[]): ExpectationReport {
  const results = expectations.map((expectation) => checkExpectation(requests, expectation));
  return { ok: results.every((result) => result.ok), results };
}

/** The report as text: one line per expectation, then its near misses. */
export function formatExpectationReport(report: ExpectationReport): string {
  const lines: string[] = [];
  for (const result of report.results) {
    lines.push(`${result.ok ? 'ok  ' : 'FAIL'} ${result.name}: ${result.ok ? `${result.expected} (${String(result.found)} matched)` : result.message}`);
    for (const miss of result.nearMisses) lines.push(`       request ${String(miss.id)} ${miss.method} ${miss.url}: ${miss.reason}`);
  }
  const failed = report.results.filter((result) => !result.ok).length;
  lines.push(failed === 0 ? `All ${String(report.results.length)} request checks passed.` : `${String(failed)} of ${String(report.results.length)} request checks failed.`);
  return `${lines.join('\n')}\n`;
}
