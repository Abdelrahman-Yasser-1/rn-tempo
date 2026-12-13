import { isSensitiveKey, redactDeep, REDACTED, redactUrl, scrubKeys } from './redact.ts';
import type { MatchedBy } from './scenarios.ts';

/** How many request entries the server keeps for a client that connects late. */
export const RING_SIZE = 500;
/** Largest body (as JSON text) kept per entry, in characters. A bigger one is cut and marked. */
export const MAX_BODY_CHARS = 32 * 1024;

export interface BodyView {
  /** Redacted. A string holding the first part of the JSON text when `truncated` is true. */
  body: unknown;
  truncated?: true;
}

export interface RequestEntry {
  /** Counts up from 1 for the life of the server; also the SSE event id. */
  id: number;
  at: string;
  method: string;
  /** The URL with sensitive query values redacted. */
  url: string;
  status: number;
  ms: number;
  scenario?: string;
  /** How the scenario was chosen: `header`, `forced`, `when`, or `normal` when the endpoint answered without one. Absent when no endpoint was reached. */
  matchedBy?: MatchedBy;
  /** The headers the endpoint marks `required` that the request left out. Absent when none were. */
  missingHeaders?: string[];
  /** The fields that break the endpoint's `request` schemas (the imported API spec), when the endpoint answered anyway (T17.H4). */
  requestIssues?: { path: string; message: string }[];
  /** Network simulation of the engine: what was applied to this request (absent when nothing was). */
  network?: NetworkNote;
  /** The GraphQL operation name (or `anonymous`) when the request was a GraphQL operation. */
  operation?: string;
  /** No endpoint answered, so the request went to the proxy target (T17.H2). */
  proxied?: true;
  /** The request came through the backend's share link. Absent for requests on the backend's own port. */
  source?: 'shared';
  req: { headers: unknown } & BodyView;
  /** `headers` are the ones the backend set on its response, redacted (`Set-Cookie` is never kept). */
  res: { headers?: Record<string, string> } & BodyView;
}

/** What the engine's delay and throttle settings did to one request. */
export interface NetworkNote {
  /** Milliseconds the answer was held back before the endpoint ran (a timeout counts its whole wait). */
  delayMs?: number;
  /** Where the delay came from: `scenario`, `endpoint`, `default`, `preset` or `timeout`. */
  delaySource?: string;
  downloadKbps?: number;
  uploadKbps?: number;
  /** The connection was closed without an answer (the `timeout` preset). */
  timedOut?: true;
  /** Test mode zeroed the delays and throttling. */
  testMode?: true;
}

export interface EntryInput {
  method: string;
  url: string;
  status: number;
  ms: number;
  scenario?: string | undefined;
  matchedBy?: MatchedBy | undefined;
  missingHeaders?: string[] | undefined;
  requestIssues?: { path: string; message: string }[] | undefined;
  network?: NetworkNote | undefined;
  operation?: string | undefined;
  proxied?: true | undefined;
  source?: 'shared' | undefined;
  reqHeaders: unknown;
  reqBody: unknown;
  resBody: unknown;
  resHeaders?: Record<string, string> | undefined;
}

/** Redacts a body at any depth, then cuts it when its JSON text is longer than the cap. */
export function viewBody(value: unknown, max = MAX_BODY_CHARS): BodyView {
  const redacted = redactDeep(value);
  const text = redacted === undefined ? undefined : JSON.stringify(redacted);
  if (text === undefined || text.length <= max) return { body: redacted };
  return { body: text.slice(0, max), truncated: true };
}

/** Headers whose value is a URL, so a sign-in code in its query (`?code=`) is hidden as in a logged URL. */
const URL_HEADERS = new Set(['location', 'content-location', 'refresh']);

/** Response headers with sensitive values hidden and API keys scrubbed. */
function viewHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      isSensitiveKey(name) ? REDACTED : URL_HEADERS.has(name.toLowerCase()) ? redactUrl(value) : scrubKeys(value),
    ]),
  );
}

/**
 * The last requests, kept in memory, plus the clients listening for new ones. Every entry is built
 * from redacted values, so nothing downstream (the SSE stream, a UI) ever sees a secret. `url` must
 * already be redacted by the caller (`redactUrl`).
 */
export class RequestLog {
  private readonly entries: RequestEntry[] = [];
  private readonly listeners = new Set<(entry: RequestEntry) => void>();
  private nextId = 1;

  private readonly size: number;

  constructor(size = RING_SIZE) {
    this.size = size;
  }

  record(input: EntryInput, now: Date = new Date()): RequestEntry {
    const req = viewBody(input.reqBody);
    const res = viewBody(input.resBody);
    const entry: RequestEntry = {
      id: this.nextId++,
      at: now.toISOString(),
      method: input.method,
      url: input.url,
      status: input.status,
      ms: input.ms,
      ...(input.scenario === undefined ? {} : { scenario: input.scenario }),
      ...(input.matchedBy === undefined ? {} : { matchedBy: input.matchedBy }),
      ...(input.missingHeaders === undefined || input.missingHeaders.length === 0 ? {} : { missingHeaders: [...input.missingHeaders] }),
      ...(input.requestIssues === undefined || input.requestIssues.length === 0 ? {} : { requestIssues: input.requestIssues.map((issue) => ({ path: issue.path, message: issue.message })) }),
      ...(input.network === undefined ? {} : { network: input.network }),
      ...(input.operation === undefined ? {} : { operation: input.operation }),
      ...(input.proxied === true ? { proxied: true as const } : {}),
      ...(input.source === undefined ? {} : { source: input.source }),
      req: { headers: redactDeep(input.reqHeaders), ...req },
      res: input.resHeaders === undefined ? res : { headers: viewHeaders(input.resHeaders), ...res },
    };
    this.entries.push(entry);
    if (this.entries.length > this.size) this.entries.shift();
    for (const listener of this.listeners) listener(entry);
    return entry;
  }

  /** The kept entries, oldest first, optionally only those after an id. */
  snapshot(afterId = 0): RequestEntry[] {
    return this.entries.filter((entry) => entry.id > afterId);
  }

  /** Calls `listener` for each new entry. Returns the function that removes it. */
  subscribe(listener: (entry: RequestEntry) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}
