import type { RunnerHeader, RunnerRequest, RunnerSaveScenario } from '../api/admin-api.gen';
import type { HttpRequest, MatchedBy, RequestEntry } from '../api/types';
import { servedBy } from './traffic';

/** What the engine writes in place of a value it hides from the log. */
export const HIDDEN = '[REDACTED]';

/** A header list from a logged header object, in its order; repeated values are joined. */
export function headerList(headers: unknown): RunnerHeader[] {
  if (typeof headers !== 'object' || headers === null) return [];
  return Object.entries(headers).map(([name, value]) => ({
    name,
    value: Array.isArray(value) ? value.map(String).join(', ') : String(value),
  }));
}

/** A logged body as text: JSON pretty-printed, text as it is, `null` when there was none. */
export function prettyBody(value: unknown): string | null {
  if (value === undefined) return null;
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

/** True when the value holds something the engine hid from the log. */
export function holdsHidden(value: unknown): boolean {
  if (typeof value === 'string') return value.includes(HIDDEN);
  if (Array.isArray(value)) return value.some(holdsHidden);
  if (typeof value === 'object' && value !== null) return Object.values(value).some(holdsHidden);
  return false;
}

const MATCHED: Record<MatchedBy, string> = {
  header: 'the scenario header',
  then: 'the scenario before it',
  forced: 'the scenario picked in Mocks',
  when: 'a when-condition',
  rotation: 'Rotation (sequential/random)',
  normal: 'the default response',
};

/** One line on why this response was sent, by who served it and how the scenario was chosen. */
export function matchedLine(entry: RequestEntry): string {
  const source = servedBy(entry);
  if (source === 'passthrough') return 'Passthrough: no endpoint matched, so the request went to the upstream server.';
  if (source === 'captured') return 'Captured by an inbox endpoint, which keeps the request.';
  if (source === 'none' || entry.matchedBy === undefined) return 'No endpoint matched this method and path.';
  const why = `Matched by ${MATCHED[entry.matchedBy]}`;
  if (entry.matchedBy === 'header') {
    const sent = headerList(entry.req.headers).find((header) => header.name.toLowerCase() === 'x-tempo-scenario');
    if (sent !== undefined) return `${why} x-tempo-scenario: ${sent.value} → scenario "${entry.scenario ?? sent.value}".`;
  }
  return entry.scenario === undefined ? `${why}.` : `${why}: scenario "${entry.scenario}".`;
}

/** Headers the server sets for each connection, so a replay leaves them to the new request. */
const CONNECTION_HEADERS = new Set(['host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'accept-encoding', 'upgrade', 'te']);
const SENDABLE = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
type Sendable = (typeof SENDABLE)[number];
const isSendable = (method: string): method is Sendable => (SENDABLE as readonly string[]).includes(method);
/** What the engine logs in place of a body it does not keep (`[211 bytes, not JSON]`, `[40 bytes captured by the inbox]`). */
const BODY_NOTE = /^\[\d+ bytes[^\]]*\]$/;

export type Replay =
  | { ok: true; request: HttpRequest; leftOut: string[] }
  | { ok: false; reason: string };

/**
 * The logged request, ready to send again to the backend. Headers the engine hid are left out (the log holds no
 * value to send), and so are the ones each connection sets. A body the log did not keep cannot be sent again.
 */
export function replayOf(entry: RequestEntry): Replay {
  const method = entry.method.toUpperCase();
  if (!isSendable(method)) return { ok: false, reason: 'Replay sends GET, POST, PUT, PATCH and DELETE requests.' };
  if (entry.req.truncated === true) return { ok: false, reason: 'The log kept only the start of this body, so it cannot be sent again.' };
  if (typeof entry.req.body === 'string' && BODY_NOTE.test(entry.req.body))
    return { ok: false, reason: 'The log did not keep this body, so it cannot be sent again.' };
  const headers: [string, string][] = [];
  const leftOut: string[] = [];
  for (const header of headerList(entry.req.headers)) {
    const name = header.name.toLowerCase();
    if (CONNECTION_HEADERS.has(name)) continue;
    if (header.value.includes(HIDDEN)) leftOut.push(name);
    else headers.push([header.name, header.value]);
  }
  const body = entry.req.body === undefined ? null : typeof entry.req.body === 'string' ? entry.req.body : JSON.stringify(entry.req.body);
  return { ok: true, request: { method, path: entry.url, headers, body }, leftOut };
}

/** A replay's row: the first entry after `after` with the same method and URL. */
export function replayRow(entries: readonly RequestEntry[], after: number, method: string, url: string): RequestEntry | undefined {
  return entries.find((entry) => entry.id > after && entry.method === method && entry.url === url);
}

/**
 * Why this response cannot become a scenario, or `null` when it can. It must come from an endpoint of this backend
 * (not the upstream server, an inbox or no route) and have a whole JSON body or none.
 */
export function scenarioBlock(entry: RequestEntry): string | null {
  if (servedBy(entry) !== 'mock' || entry.matchedBy === undefined || entry.method.toUpperCase() === 'WS')
    return 'Only a response from an endpoint of this backend can be saved as a scenario.';
  if (entry.status < 100 || entry.status > 599) return 'The connection closed without a response, so there is nothing to save.';
  if (entry.res.truncated === true) return 'The log kept only the start of this body, so it cannot be saved.';
  if (typeof entry.res.body === 'string' && BODY_NOTE.test(entry.res.body)) return 'This body is not JSON, and a scenario sends JSON.';
  return null;
}

/** The request `POST /runner/save-scenario` takes to save this response on the endpoint that served it. */
export function scenarioRequest(entry: RequestEntry, name: string, replace: boolean): RunnerSaveScenario {
  const headers = headerList(entry.res.headers).filter((header) => !header.value.includes(HIDDEN));
  return {
    method: entry.method.toUpperCase(),
    url: entry.url,
    name,
    response: { status: entry.status, headers, encoding: 'utf8', body: entry.res.body === undefined ? '' : JSON.stringify(entry.res.body) },
    ...(replace ? { replace: true } : {}),
  };
}

/** A name to offer for the saved scenario: the scenario it came from, else the status. */
export const suggestedScenario = (entry: RequestEntry): string =>
  entry.scenario !== undefined && entry.matchedBy !== 'normal' ? `${entry.scenario} copy` : `Status ${String(entry.status)}`;

/**
 * The logged request as a request of Requests: the backend's own `{{baseUrl}}` in front of the path, the headers
 * that are not hidden and the body as JSON or text.
 */
export function runnerRequestOf(entry: RequestEntry): RunnerRequest | null {
  const replay = replayOf(entry);
  if (!replay.ok) return null;
  const { method, path, headers = [], body } = replay.request;
  const request: RunnerRequest = { method, url: `{{baseUrl}}${path}`, headers: headers.map(([name, value]) => ({ name, value })) };
  if (body === null || body === undefined) return request;
  return { ...request, body: typeof entry.req.body === 'string' ? { kind: 'text', text: body } : { kind: 'json', text: JSON.stringify(entry.req.body, null, 2) } };
}
