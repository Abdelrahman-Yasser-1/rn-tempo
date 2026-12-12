import type {
  RunnerLiveKind,
  RunnerLiveMessage,
  RunnerLiveOpen,
  RunnerLiveRead,
  RunnerRequest,
  RunnerSendSettings,
} from '../api/admin-api.gen';

import { jsonProblem } from './body';

/**
 * Live requests (T17.E7): a WebSocket or an event stream (SSE) that the engine opens and holds. A request is live when
 * its method is `WS` or `SSE`, so it is saved, listed and opened like any other request.
 */
export const LIVE_METHODS = ['WS', 'SSE'] as const;
export type LiveMethod = (typeof LIVE_METHODS)[number];

/** What each live method is for, as the picker says it. */
export const LIVE_HINT: Readonly<Record<LiveMethod, string>> = {
  WS: 'WebSocket, messages both ways',
  SSE: 'server events, receive only',
};

/** The most messages the app keeps for one connection, as the engine does. */
export const MAX_MESSAGES = 1000;

/** The kind of live connection a method opens, or `undefined` for a plain HTTP request. */
export function liveKind(method: string): RunnerLiveKind | undefined {
  const upper = method.toUpperCase();
  if (upper === 'WS') return 'websocket';
  if (upper === 'SSE') return 'sse';
  return undefined;
}

const PROTOCOL_HEADER = 'sec-websocket-protocol';

/**
 * What `POST /runner/live` takes for a live request. A WebSocket offers the subprotocols named in a
 * `Sec-WebSocket-Protocol` header and sends no body. An event stream is a GET, or a POST when the request has a body.
 */
export function liveOpenBody(
  request: RunnerRequest,
  environment?: string,
  settings?: RunnerSendSettings,
): RunnerLiveOpen {
  const kind = liveKind(request.method) ?? 'websocket';
  const extra = {
    ...(environment === undefined ? {} : { environment }),
    ...(settings === undefined ? {} : { settings }),
  };
  if (kind === 'sse') {
    const method = request.body === undefined ? 'GET' : 'POST';
    return { kind, request: { ...request, method }, ...extra };
  }
  const protocols = [
    ...new Set(
      request.headers
        .filter((header) => header.name.toLowerCase() === PROTOCOL_HEADER)
        .flatMap((header) => header.value.split(','))
        .map((name) => name.trim())
        .filter((name) => name !== ''),
    ),
  ];
  return {
    kind,
    request: {
      method: 'GET',
      url: request.url,
      headers: request.headers.filter((header) => header.name.toLowerCase() !== PROTOCOL_HEADER),
    },
    ...(protocols.length > 0 ? { protocols } : {}),
    ...extra,
  };
}

/** The `seq` to read after: the newest message the app has. */
export const lastSeq = (messages: readonly RunnerLiveMessage[]): number =>
  messages[messages.length - 1]?.seq ?? 0;

/**
 * The messages after a read: the ones newer than `seen` (and than the newest in the list) added in order, the oldest
 * dropped beyond the cap.
 */
export function mergeRead(
  messages: readonly RunnerLiveMessage[],
  read: RunnerLiveRead,
  seen = 0,
): RunnerLiveMessage[] {
  const last = Math.max(seen, lastSeq(messages));
  const added = read.messages.filter((message) => message.seq > last);
  if (added.length === 0) return messages as RunnerLiveMessage[];
  const next = [...messages, ...added];
  return next.length > MAX_MESSAGES ? next.slice(next.length - MAX_MESSAGES) : next;
}

export type DirectionFilter = 'all' | 'in' | 'out';

/** The messages that match a direction and a piece of text (case ignored, in the data or the event name). */
export function filterMessages(
  messages: readonly RunnerLiveMessage[],
  direction: DirectionFilter,
  text: string,
): RunnerLiveMessage[] {
  const needle = text.trim().toLowerCase();
  return messages.filter(
    (message) =>
      (direction === 'all' || message.direction === direction || message.direction === 'info') &&
      (needle === '' ||
        message.data.toLowerCase().includes(needle) ||
        (message.event ?? '').toLowerCase().includes(needle)),
  );
}

/** One line for the list: the first line of the data, shortened. Binary data says its size. */
export function summary(message: RunnerLiveMessage): string {
  if (message.type === 'binary')
    return `Binary, ${String(Math.floor((message.data.length * 3) / 4))} bytes`;
  const line = message.data.trim().split(/\r?\n/)[0] ?? '';
  const short = line.length > 200 ? `${line.slice(0, 200)}…` : line;
  return short === '' ? '(empty)' : short;
}

/** The data as shown in full: JSON indented, anything else as it came. */
export function fullData(message: RunnerLiveMessage): string {
  if (message.type === 'binary') return message.data;
  const trimmed = message.data.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return message.data;
    }
  }
  return message.data;
}

/** The arrow and words for a message's direction. */
export function directionLabel(message: RunnerLiveMessage): { arrow: string; words: string } {
  if (message.direction === 'out') return { arrow: '↑', words: 'Sent' };
  if (message.direction === 'in') return { arrow: '↓', words: 'Received' };
  return { arrow: '•', words: 'Connection' };
}

/** The time of a message as the list shows it (hours, minutes, seconds), in local time. */
export function timeOf(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export type MessageFormat = 'text' | 'json';

/** Why a message can't be sent as written, or `null`. JSON is checked before it goes. */
export function messageProblem(text: string, format: MessageFormat): string | null {
  if (text === '') return 'Write a message first.';
  if (format !== 'json') return null;
  const problem = jsonProblem(text);
  return problem === null
    ? null
    : `Not valid JSON: ${problem.message} (line ${String(problem.line)}, column ${String(problem.column)}).`;
}

/** Whether a part of the request is left out for a live request: checks have no response to run on, and a WebSocket sends no body. */
export function liveHides(method: string, section: string): boolean {
  const kind = liveKind(method);
  if (kind === undefined) return false;
  return section === 'tests' || (kind === 'websocket' && section === 'body');
}
