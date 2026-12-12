import type { RequestEntry } from '../shared/admin-api.ts';
import { capText, redactHeaders } from './guard.ts';

/** Bodies longer than this reach the agent cut, with a note. */
export const MAX_LOGGED_BODY = 4000;

function bodyView(view: { body?: unknown; truncated?: true }, cap: number): unknown {
  if (view.body === undefined) return undefined;
  const raw = typeof view.body === 'string' ? view.body : JSON.stringify(view.body);
  if (raw.length <= cap && view.truncated !== true) return view.body;
  return capText(raw, cap);
}

/** One request log entry as an agent sees it: headers redacted again, bodies cut. */
export function logRow(entry: RequestEntry, cap = MAX_LOGGED_BODY): Record<string, unknown> {
  return {
    id: entry.id,
    at: entry.at,
    method: entry.method,
    url: entry.url,
    status: entry.status,
    ms: entry.ms,
    ...(entry.scenario === undefined ? {} : { scenario: entry.scenario }),
    ...(entry.proxied === true ? { proxied: true } : {}),
    request: { headers: redactHeaders(entry.req.headers), body: bodyView(entry.req, cap) },
    response: { body: bodyView(entry.res, cap) },
  };
}
