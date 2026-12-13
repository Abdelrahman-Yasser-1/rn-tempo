import type { EndpointDef, LiveClient, LiveLine } from '../api/types';

/** The kinds of route that have their own view in place of Try it (E7). `capture` is the engine's `inbox` type. */
export type EndpointKind = 'graphql' | 'websocket' | 'sse' | 'capture';

/**
 * The route's own kind, or null for a route that Try it sends. The app's endpoint types do not list the engine's `inbox`
 * type, so it is read from the raw type, as Settings does for the capture address.
 */
export function kindOf(endpoint: EndpointDef): EndpointKind | null {
  const type: string = endpoint.type;
  if (type === 'graphql' || type === 'websocket' || type === 'sse') return type;
  return type === 'inbox' ? 'capture' : null;
}

/** The name of the kind's own view among the route's views. */
export const KIND_VIEW_TITLES: Record<EndpointKind, string> = { graphql: 'Query', websocket: 'Live', sse: 'Live', capture: 'Captured' };

/** What a capture route sends back to the sender, from its definition (the engine's defaults when it sets none). */
export function captureReply(endpoint: EndpointDef): { status: number; body: unknown } {
  const raw = endpoint as unknown as { status?: unknown; body?: unknown };
  return { status: typeof raw.status === 'number' ? raw.status : 200, body: raw.body === undefined ? { received: true } : raw.body };
}

export type MessageFormat = 'json' | 'text';

/** What a message or a welcome message sends: the parsed JSON, or the text as it is. */
export function messageValue(text: string, format: MessageFormat): { ok: true; value: unknown } | { ok: false; message: string } {
  if (format === 'text') return { ok: true, value: text };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, message: 'The message is not valid JSON. Pick Text to send it as text.' };
  }
}

/** A saved welcome message as the editor shows it, with the format it was written in. */
export function messageText(value: unknown): { text: string; format: MessageFormat } {
  if (value === undefined) return { text: '', format: 'json' };
  if (typeof value === 'string') return { text: value, format: 'text' };
  return { text: JSON.stringify(value, null, 2), format: 'json' };
}

/** The body of a GraphQL request, or why the variables cannot be sent. */
export function graphqlBody(query: string, variables: string, operationName: string): { ok: true; body: string } | { ok: false; message: string } {
  let parsed: unknown;
  if (variables.trim() !== '') {
    try {
      parsed = JSON.parse(variables) as unknown;
    } catch {
      return { ok: false, message: 'The variables are not valid JSON.' };
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false, message: 'The variables are a JSON object: { "id": 1 }.' };
  }
  const name = operationName.trim();
  return { ok: true, body: JSON.stringify({ query, ...(parsed === undefined ? {} : { variables: parsed }), ...(name === '' ? {} : { operationName: name }) }) };
}

/** JSON text indented, or the text as it is when it is not JSON. */
export function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** A captured body as it is shown: indented when it is JSON, base64 as it was kept. */
export function capturedBody(detail: { body: string; encoding: 'utf8' | 'base64' }): { text: string; json: boolean } {
  if (detail.encoding === 'base64') return { text: detail.body, json: false };
  try {
    return { text: JSON.stringify(JSON.parse(detail.body), null, 2), json: true };
  } catch {
    return { text: detail.body, json: false };
  }
}

/** A connected client as the lists name it: the app user it signed in as, else its id. */
export const clientName = (client: Pick<LiveClient, 'id' | 'user'>): string => client.user ?? client.id;

/** How long a client has been connected, short: `40s`, `12m`, `3h`, `2d`. */
export function connectedFor(connectedAt: string, now: number): string {
  const seconds = Math.max(0, Math.floor((now - new Date(connectedAt).getTime()) / 1000));
  if (seconds < 60) return `${String(seconds)}s`;
  if (seconds < 3600) return `${String(Math.floor(seconds / 60))}m`;
  if (seconds < 86_400) return `${String(Math.floor(seconds / 3600))}h`;
  return `${String(Math.floor(seconds / 86_400))}d`;
}

/**
 * Where a logged message went, in the design's words: `↓ to all`, `↓ to <client>`, `↑ <client>`, a data change sent to
 * the subscribers, or a client connecting or leaving. `out` is the backend's, so it gets the warm colour.
 */
export function lineRoute(line: Pick<LiveLine, 'direction' | 'clientId'>, clients: readonly LiveClient[]): { text: string; tone: 'out' | 'in' | 'quiet' } {
  const known = clients.find((client) => client.id === line.clientId);
  const who = known === undefined ? line.clientId : clientName(known);
  switch (line.direction) {
    case 'out':
      return { text: `↓ to ${who ?? 'all'}`, tone: 'out' };
    case 'in':
      return { text: `↑ ${who ?? 'a client'}`, tone: 'in' };
    case 'event':
      return { text: '↓ data change', tone: 'out' };
    default:
      return { text: who === undefined ? 'connection' : `· ${who}`, tone: 'quiet' };
  }
}

/** The address a client connects to: a WebSocket route's address uses ws or wss. */
export const liveAddress = (url: string, kind: EndpointKind): string => (kind === 'websocket' ? url.replace(/^http/, 'ws') : url);
