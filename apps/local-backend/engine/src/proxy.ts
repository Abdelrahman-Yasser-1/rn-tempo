import type { IncomingHttpHeaders } from 'node:http';

import { problemReply, type Reply, type RequestCtx } from './http.ts';
import type { OutboundPolicy } from './outbound.ts';
import { RunnerNetworkError, RunnerSendError, sendOverNetwork } from './runner/send.ts';
import type { Proxy } from './schema.ts';
import type { RunnerHeader, RunnerResponse } from './shared/admin-api.ts';

/** Set on every request the proxy sends, so a target that points back at this backend is caught instead of looping. */
export const PROXIED_HEADER = 'x-tempo-proxied';

/** Headers about one connection, not the request: never passed from one side to the other. */
const HOP_BY_HOP = ['connection', 'keep-alive', 'proxy-connection', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'host', 'content-length'];
/** Also kept from the target: the engine unpacks a compressed response itself, so the app always gets it as is. */
const NOT_SENT = new Set([...HOP_BY_HOP, 'accept-encoding']);
/** The body comes back unpacked, and CORS is answered by this backend's own settings (the app talks to this origin). */
const NOT_RETURNED = new Set([...HOP_BY_HOP, 'content-encoding']);

/** The target's origin and path, then the request's whole path and query: `https://api.test/v2` + `/items?x=1`. */
export function proxyUrl(target: string, requestUrl: string): string {
  const base = new URL(target);
  const incoming = new URL(requestUrl, 'http://local');
  return `${base.origin}${base.pathname.replace(/\/+$/, '')}${incoming.pathname}${incoming.search}`;
}

/** The app's headers as they go to the target: without connection headers and without the engine's own `x-tempo-*` ones. */
export function forwardHeaders(headers: IncomingHttpHeaders): RunnerHeader[] {
  const list: RunnerHeader[] = [];
  for (const [name, value] of Object.entries(headers)) {
    const key = name.toLowerCase();
    if (value === undefined || NOT_SENT.has(key) || key.startsWith('x-tempo-')) continue;
    for (const one of Array.isArray(value) ? value : [value]) list.push({ name: key, value: one });
  }
  list.push({ name: PROXIED_HEADER, value: '1' });
  return list;
}

/** A `Location` on the target's own address becomes a path on this backend, so the app follows it here and stays proxied. */
function localLocation(location: string, answeredUrl: string, target: string): string {
  let resolved: URL;
  try {
    resolved = new URL(location, answeredUrl);
  } catch {
    return location;
  }
  const base = new URL(target);
  const prefix = base.pathname.replace(/\/+$/, '');
  if (resolved.origin !== base.origin) return location;
  if (prefix !== '' && resolved.pathname !== prefix && !resolved.pathname.startsWith(`${prefix}/`)) return location;
  const path = resolved.pathname.slice(prefix.length);
  return `${path === '' ? '/' : path}${resolved.search}${resolved.hash}`;
}

/** What the request log keeps of a proxied body: JSON parsed, other text as text, bytes not at all. */
function loggedBody(response: RunnerResponse): unknown {
  if (response.encoding !== 'utf8' || response.body === '') return undefined;
  try {
    return JSON.parse(response.body) as unknown;
  } catch {
    return response.body;
  }
}

/** The target's response as this backend's reply. */
export function replyFromTarget(response: RunnerResponse, target: string): Reply {
  const headers: Record<string, string> = {};
  const cookies: string[] = [];
  for (const { name, value } of response.headers) {
    const key = name.toLowerCase();
    if (NOT_RETURNED.has(key) || key.startsWith('access-control-')) continue;
    if (key === 'set-cookie') {
      cookies.push(value);
      continue;
    }
    const kept = key === 'location' ? localLocation(value, response.url, target) : value;
    headers[key] = headers[key] === undefined ? kept : `${headers[key]}, ${kept}`;
  }
  const logged = loggedBody(response);
  return {
    status: response.status,
    headers,
    raw: Buffer.from(response.body, response.encoding),
    ...(logged === undefined ? {} : { body: logged }),
    ...(cookies.length === 0 ? {} : { cookies }),
    proxied: true,
  };
}

export interface ProxyResult {
  reply: Reply;
  /** The target's response, when it answered. */
  response?: RunnerResponse;
}

/**
 * Sends a request that no endpoint answers to the proxy target and turns the response into the reply. `local` says the
 * engine runs on the user's machine: only then is an untrusted certificate accepted. Redirects go back to the app.
 */
export async function forwardToTarget(ctx: RequestCtx, proxy: Proxy, policy: OutboundPolicy, local: boolean): Promise<ProxyResult> {
  if (ctx.headers[PROXIED_HEADER] !== undefined) {
    return {
      reply: { ...problemReply(508, { title: 'Loop Detected', detail: 'This request came from this backend\'s own proxy, so it is not sent on again. Check that the proxy target is the real API and not this backend.' }), proxied: true },
    };
  }
  const url = proxyUrl(proxy.target, ctx.url);
  const host = new URL(url).host;
  const withBody = ctx.bodyText !== '' && ctx.method !== 'GET' && ctx.method !== 'HEAD';
  try {
    const response = await sendOverNetwork(
      { method: ctx.method, url, headers: forwardHeaders(ctx.headers), ...(withBody ? { body: { kind: 'text' as const, text: ctx.bodyText } } : {}) },
      { followRedirects: false, timeoutMs: proxy.timeoutMs, insecureTls: local && proxy.acceptAnyCertificate },
      policy,
    );
    if (response.truncated) {
      return { reply: { ...problemReply(502, { title: 'Bad Gateway', detail: `The response from ${host} is larger than 16 MB, so the proxy did not pass it on.` }), proxied: true } };
    }
    return { reply: replyFromTarget(response, proxy.target), response };
  } catch (error) {
    if (!(error instanceof RunnerNetworkError) && !(error instanceof RunnerSendError)) throw error;
    const timedOut = error.message.startsWith('No response');
    return {
      reply: {
        ...problemReply(timedOut ? 504 : 502, { title: timedOut ? 'Gateway Timeout' : 'Bad Gateway', detail: `The proxy could not get a response from ${host}: ${error.message}` }),
        proxied: true,
      },
    };
  }
}
