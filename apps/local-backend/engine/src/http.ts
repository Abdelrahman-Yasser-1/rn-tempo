import type { Readable } from 'node:stream';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';

import { problem, PROBLEM_CONTENT_TYPE, type FieldIssue } from './shared/problem.ts';
import type { MatchedBy } from './shared/scenarios.ts';

import type { AuthUser } from './accounts.ts';
import type { RequestPlan } from './network.ts';
import type { PlaceholderContext } from './placeholders.ts';

/** A request as the engine sees it: the listener has already read the (size-limited) body. */
export interface RequestCtx {
  method: string;
  /** The path without the query string. */
  path: string;
  /** The URL as received, for logs (redact before storing). */
  url: string;
  query: URLSearchParams;
  headers: IncomingHttpHeaders;
  bodyText: string;
  /** The client's address (after the trusted proxy, when there is one). Used for per-address limits; never logged as is. */
  ip?: string;
  /** `scheme://host` the client used, for absolute URLs in answers. */
  origin?: string;
  /** The raw request, for upload endpoints only (their body is not read up front). */
  stream?: IncomingMessage;
  /** Set once the access token has been verified (`auth: "bearer"` endpoints, `me`, `logout`, ...). */
  user?: AuthUser;
  /** The scenario that was picked for this request, when it still reaches the endpoint. */
  scenario?: string;
  /** The delay and throttling of this request, worked out before its body was read. The engine makes one when it is missing. */
  plan?: RequestPlan;
  /** What the placeholders of this request can see; the engine sets it once the endpoint is known. */
  values?: PlaceholderContext;
  /** The headers the endpoint marks `required` that this request left out (static endpoints). */
  missingHeaders?: string[];
  /** The fields that break the endpoint's `request` schemas when it only notes them (`invalidRequests: "log"`, T17.H4). */
  requestIssues?: FieldIssue[];
  /** What the request log shows for a body the endpoint read itself (an inbox): a length, never the bytes. */
  bodyNote?: string;
  /** The access token came from the session cookie, not an `Authorization` header (so CSRF rules apply). */
  viaCookie?: boolean;
  /** A WebSocket upgrade or an event stream: GETs that stay open, so a cookie on them needs an `Origin` check, not a CSRF header. */
  live?: boolean;
  /** A cookie-authenticated unsafe request was refused by the CSRF check: answer 403, not 401. */
  csrfRefused?: boolean;
  /** Aborts when the client goes away, so waiting stops at once. */
  signal?: AbortSignal;
  /** The request came through the backend's share link (ADR-019). */
  source?: 'shared';
}

export interface Reply {
  status: number;
  headers: Record<string, string>;
  /** Sent as JSON. `undefined` sends no body. */
  body?: unknown;
  /** Sent as is (text or bytes) instead of JSON. */
  raw?: string | Uint8Array;
  /** A stored file to stream, with the byte range to send. */
  file?: { path: string; start: number; end: number };
  /** A stream sent as the body (a snapshot); it is destroyed if the client goes away. */
  stream?: Readable;
  /** The scenario that shaped this reply. */
  scenario?: string;
  /** How the scenario was chosen (`normal` when the endpoint answered without one). Absent when no endpoint was reached. */
  matchedBy?: MatchedBy;
  /** The GraphQL operation this reply answered, for the request log and the stats. */
  operation?: string;
  /** The reply came from the proxy target (T17.H2), or the proxy refused to send the request on. */
  proxied?: true;
  /** Send the body at this many kilobits per second. */
  downloadKbps?: number;
  /** An open stream (SSE) that lives as long as the client does: no throttling applies to it. */
  live?: true;
  /** `Set-Cookie` values (a header that cannot be joined, so each is sent on its own line). */
  cookies?: string[];
  /** Send part of the answer, then destroy the connection (the `dropRate` fault). */
  drop?: true;
  /** An answer the engine itself made as a page (the OAuth sign-in page): the team server keeps its strict policy. */
  page?: true;
  /** Close the connection without sending anything (the `timeout` preset). */
  close?: true;
  /** The client left while the engine was waiting: nothing is sent. */
  abandoned?: true;
  /** An error the engine made itself (`problemReply`), which the backend's error format may reshape. */
  problem?: true;
}

export const jsonReply = (status: number, body: unknown, headers: Record<string, string> = {}): Reply => ({
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  body,
});

/** An RFC 9457 problem. `message` repeats `detail` for clients written against dummyjson's `{ message }` errors. */
export function problemReply(
  status: number,
  options: { title?: string; detail?: string; errors?: FieldIssue[]; headers?: Record<string, string>; extra?: Record<string, unknown> } = {},
): Reply {
  const body = problem(status, {
    ...(options.title === undefined ? {} : { title: options.title }),
    ...(options.detail === undefined ? {} : { detail: options.detail }),
    ...(options.errors === undefined ? {} : { errors: options.errors }),
  });
  return {
    status,
    headers: { 'content-type': PROBLEM_CONTENT_TYPE, ...options.headers },
    body: { ...body, message: body.detail ?? body.title, ...options.extra },
    problem: true,
  };
}

export type JsonBody = { ok: true; value: unknown } | { ok: false; reply: Reply };

/** The JSON body of a request. An empty body is `undefined`; anything else must be valid JSON. */
export function readJson(ctx: RequestCtx): JsonBody {
  if (ctx.bodyText.trim() === '') return { ok: true, value: undefined };
  const type = String(ctx.headers['content-type'] ?? '');
  if (type !== '' && !/json/i.test(type)) {
    return { ok: false, reply: problemReply(415, { title: 'Unsupported Media Type', detail: 'Send the body as application/json.' }) };
  }
  try {
    return { ok: true, value: JSON.parse(ctx.bodyText) as unknown };
  } catch {
    return { ok: false, reply: problemReply(400, { detail: 'The request body is not valid JSON.' }) };
  }
}

/** What goes into the request log for a request body: parsed JSON, or a placeholder (never raw text). */
export function loggableBody(ctx: RequestCtx): unknown {
  if (ctx.bodyNote !== undefined) return ctx.bodyNote;
  if (ctx.bodyText === '') return undefined;
  try {
    return JSON.parse(ctx.bodyText) as unknown;
  } catch {
    return `[${Buffer.byteLength(ctx.bodyText)} bytes, not JSON]`;
  }
}
