import { randomUUID } from 'node:crypto';
import { request as httpRequest, type ClientRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';

import { WebSocket, type RawData } from 'ws';

import { checkOutboundUrl, safeAddresses, type OutboundPolicy } from '../outbound.ts';
import type { RunnerHeader, RunnerInherited, RunnerLiveKind, RunnerLiveMessage, RunnerLiveRead, RunnerLiveSession, RunnerRequest, RunnerSendSettings } from '../shared/admin-api.ts';
import { MAX_RUNNER_TEXT } from './request.ts';
import { clampTimeout, encodeBody, MAX_RUNNER_RESPONSE, prepareSend, RunnerNetworkError, RunnerSendError } from './send.ts';

/**
 * Live connections of the request runner (T17.E7): a WebSocket or an event stream (SSE) that the engine opens and holds,
 * so CORS and the webview's limits do not apply. The runner reads what arrived with `after`, sends WebSocket messages and
 * closes the connection. The address is checked as a send's is, and the connection goes to an address that was checked.
 */

export const MAX_LIVE_SESSIONS = 10;
export const MAX_LIVE_MESSAGES = 1000;
/** The most of one message that is kept (a longer one is cut and marked `truncated`). */
export const MAX_LIVE_MESSAGE = 1024 * 1024;
const MAX_PROTOCOLS = 20;
const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
/** Headers the WebSocket handshake sets itself: one of the request's would break it. */
const HANDSHAKE_HEADERS = new Set(['host', 'connection', 'upgrade', 'content-length', 'sec-websocket-key', 'sec-websocket-version', 'sec-websocket-extensions', 'sec-websocket-protocol']);
const TRY_NEXT_ADDRESS = new Set(['ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'EADDRNOTAVAIL', 'EAFNOSUPPORT']);

/** No live connection with that id (a 404). */
export class LiveNotFound extends Error {}
/** Too many live connections are open (a 409). */
export class LiveLimit extends Error {}

/** What `POST /runner/live` asks for, checked and with its variables filled in. */
export interface LiveOpen {
  kind: RunnerLiveKind;
  request: RunnerRequest;
  protocols: string[];
  settings: RunnerSendSettings;
}

/** Reads the body of `POST /runner/live`, or throws a reason (`RunnerSendError`). `lookup` returns an environment's values. */
export function parseLiveOpen(
  value: unknown,
  lookup: (environment: string) => Record<string, string> | undefined = () => undefined,
  environmentDefaults?: (environment: string) => Pick<RunnerInherited, 'headers' | 'auth'>,
  appUser?: (login: string, url: string) => string,
): LiveOpen {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new RunnerSendError('Send { "kind": "websocket" or "sse", "request": { … } }.');
  const { kind, protocols, ...rest } = value as Record<string, unknown>;
  for (const key of Object.keys(rest)) if (!['request', 'environment', 'variables', 'settings'].includes(key)) throw new RunnerSendError(`"${key}" is not part of a live connection.`);
  if (kind !== 'websocket' && kind !== 'sse') throw new RunnerSendError('"kind" is "websocket" or "sse".');
  const offered: string[] = [];
  if (protocols !== undefined) {
    if (kind !== 'websocket') throw new RunnerSendError('"protocols" are WebSocket subprotocols; an event stream has none.');
    if (!Array.isArray(protocols) || protocols.length > MAX_PROTOCOLS) throw new RunnerSendError(`"protocols" is a list of up to ${String(MAX_PROTOCOLS)} subprotocol names.`);
    for (const protocol of protocols) {
      if (typeof protocol !== 'string' || !TOKEN.test(protocol) || protocol.length > 200) throw new RunnerSendError('A subprotocol name is letters, digits and - (no spaces or commas).');
      if (!offered.includes(protocol)) offered.push(protocol);
    }
  }
  const prepared = prepareSend(rest, lookup, undefined, environmentDefaults, appUser);
  if (kind === 'websocket' && prepared.request.body !== undefined) throw new RunnerSendError('A WebSocket has no body: send messages once it is open.');
  return { kind, request: prepared.request, protocols: offered, settings: prepared.settings };
}

/** The URL to connect to, in its http: or https: form, checked against the policy. A WebSocket also takes ws: and wss:. */
export function liveUrl(raw: string, kind: RunnerLiveKind, policy: OutboundPolicy): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new RunnerSendError('That is not a valid URL.');
  }
  if (kind === 'websocket' && (url.protocol === 'ws:' || url.protocol === 'wss:')) url.protocol = url.protocol === 'ws:' ? 'http:' : 'https:';
  else if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new RunnerSendError(kind === 'websocket' ? 'A WebSocket URL starts with ws:, wss:, http: or https:.' : 'An event stream URL starts with http: or https:.');
  try {
    return checkOutboundUrl(url.href, policy);
  } catch (error) {
    throw new RunnerSendError(error instanceof Error ? error.message : 'That URL cannot be called.');
  }
}

/** Header list to an object for Node: repeated names are joined (Cookie with "; ", others with ", "). */
function headerObject(headers: RunnerHeader[], skip: ReadonlySet<string> = new Set()): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { name, value } of headers) {
    const key = name.toLowerCase();
    if (skip.has(key)) continue;
    out[key] = out[key] === undefined ? value : `${out[key]}${key === 'cookie' ? '; ' : ', '}${value}`;
  }
  return out;
}

function rawHeaders(response: IncomingMessage): RunnerHeader[] {
  const list: RunnerHeader[] = [];
  for (let index = 0; index + 1 < response.rawHeaders.length; index += 2) list.push({ name: response.rawHeaders[index] ?? '', value: response.rawHeaders[index + 1] ?? '' });
  return list;
}

/** A connection that failed before it was made, so another address of the host may answer. */
class NotConnected extends Error {}

function failure(error: unknown, url: URL): Error {
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && TRY_NEXT_ADDRESS.has(code)) return new NotConnected(code);
  if (error instanceof RunnerNetworkError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return new RunnerNetworkError(`Could not find the host ${url.hostname}.`);
  if (/certificate|self[- ]signed|CERT_/i.test(message) || (typeof code === 'string' && code.includes('CERT'))) return new RunnerNetworkError(`The server's TLS certificate is not trusted (${message}). For a local server with a self-signed certificate, turn on "insecureTls".`);
  return new RunnerNetworkError(message === '' ? 'The connection failed.' : message);
}

/** What a transport tells the session about. */
interface Sink {
  message(direction: 'in' | 'out' | 'info', type: RunnerLiveMessage['type'], data: Buffer | string, extra?: { event?: string; eventId?: string }): void;
  closed(reason: string): void;
}

interface Opened {
  status: number;
  headers: RunnerHeader[];
  protocol?: string;
  send?: (text: string) => void;
  close: () => void;
}

/** Splits an event stream into messages, as the EventSource standard reads one. */
export class SseReader {
  private buffer = '';
  private data: string[] = [];
  private dataSize = 0;
  private event = '';
  private id: string | undefined;
  private first = true;
  private readonly decoder = new TextDecoder('utf-8');
  private readonly emit: (message: { event?: string; eventId?: string; data: string; truncated: boolean }) => void;

  constructor(emit: (message: { event?: string; eventId?: string; data: string; truncated: boolean }) => void) {
    this.emit = emit;
  }

  push(chunk: Buffer): void {
    let text = this.decoder.decode(chunk, { stream: true });
    if (this.first && text !== '') {
      if (text.startsWith('﻿')) text = text.slice(1);
      this.first = false;
    }
    this.buffer += text;
    for (;;) {
      const match = /\r\n|\r|\n/.exec(this.buffer);
      // A lone \r at the end may be the start of \r\n: wait for the next chunk.
      if (match === null || (match[0] === '\r' && match.index === this.buffer.length - 1)) break;
      const line = this.buffer.slice(0, match.index);
      this.buffer = this.buffer.slice(match.index + match[0].length);
      this.line(line);
    }
    // A line with no end in sight is cut, so a server cannot make the engine hold any amount of text.
    if (this.buffer.length > MAX_LIVE_MESSAGE * 2) this.buffer = this.buffer.slice(0, MAX_LIVE_MESSAGE * 2);
  }

  private line(line: string): void {
    if (line === '') {
      if (this.data.length > 0) {
        const joined = this.data.join('\n');
        const truncated = this.dataSize > MAX_LIVE_MESSAGE;
        this.emit({ data: truncated ? joined.slice(0, MAX_LIVE_MESSAGE) : joined, truncated, ...(this.event === '' ? {} : { event: this.event }), ...(this.id === undefined ? {} : { eventId: this.id }) });
      }
      this.data = [];
      this.dataSize = 0;
      this.event = '';
      return;
    }
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') this.event = value;
    else if (field === 'data') {
      if (this.dataSize <= MAX_LIVE_MESSAGE) this.data.push(value);
      this.dataSize += value.length + 1;
    } else if (field === 'id' && !value.includes('\0')) this.id = value;
  }
}

const toBuffer = (data: RawData): Buffer => (Array.isArray(data) ? Buffer.concat(data) : Buffer.isBuffer(data) ? data : Buffer.from(data));

function pinned(address: string): LookupFunction {
  const family = isIP(address) === 6 ? 6 : 4;
  return ((_host: string, options: { all?: boolean }, callback: (error: Error | null, address: string | { address: string; family: number }[], family?: number) => void) => {
    if (options.all === true) callback(null, [{ address, family }]);
    else callback(null, address, family);
  }) as unknown as LookupFunction;
}

function websocketAt(address: string, url: URL, open: LiveOpen, sink: Sink, timeoutMs: number): Promise<Opened> {
  const target = new URL(url.href);
  target.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return new Promise<Opened>((resolve, reject) => {
    let settled = false;
    // Only a socket that opened reports to the sink: a failed try on one address must not close the next one's session.
    let isOpen = false;
    let closing = false;
    let response: IncomingMessage | undefined;
    const socket = new WebSocket(target.href, open.protocols, {
      headers: headerObject(open.request.headers, HANDSHAKE_HEADERS),
      handshakeTimeout: timeoutMs,
      maxPayload: MAX_RUNNER_RESPONSE,
      followRedirects: false,
      rejectUnauthorized: open.settings.insecureTls !== true,
      lookup: pinned(address),
    });
    socket.on('upgrade', (res) => {
      response = res;
    });
    socket.on('unexpected-response', (request: ClientRequest, res: IncomingMessage) => {
      settled = true;
      res.resume();
      request.destroy();
      reject(new RunnerNetworkError(`The server answered ${String(res.statusCode ?? 0)} instead of opening a WebSocket.`));
    });
    socket.on('open', () => {
      settled = true;
      isOpen = true;
      resolve({
        status: response?.statusCode ?? 101,
        headers: response === undefined ? [] : rawHeaders(response),
        ...(socket.protocol === '' ? {} : { protocol: socket.protocol }),
        send: (text) => {
          socket.send(text);
        },
        close: () => {
          closing = true;
          socket.close(1000);
          // A server that never answers the close is let go.
          setTimeout(() => socket.terminate(), 2000).unref();
        },
      });
    });
    socket.on('message', (data, isBinary) => {
      sink.message('in', isBinary ? 'binary' : 'text', toBuffer(data));
    });
    socket.on('error', (error) => {
      if (!settled) {
        settled = true;
        reject(failure(error, url));
      } else if (isOpen && !closing) sink.closed(`Error: ${error.message}`);
    });
    socket.on('close', (code, reason) => {
      if (!settled) {
        settled = true;
        reject(new RunnerNetworkError(`The connection closed before it opened (${String(code)}).`));
        return;
      }
      if (!isOpen) return;
      const text = reason.toString('utf8');
      sink.closed(closing ? `Closed from the runner (${String(code)}${text === '' ? '' : ` ${text}`}).` : `Closed by the server (${String(code)}${text === '' ? '' : ` ${text}`}).`);
    });
  });
}

function eventStreamAt(address: string, url: URL, open: LiveOpen, sink: Sink, timeoutMs: number): Promise<Opened> {
  const encoded = encodeBody(open.request);
  const headers = headerObject(encoded.headers, new Set(['host', 'content-length']));
  if (headers.accept === undefined) headers.accept = 'text/event-stream';
  if (headers['cache-control'] === undefined) headers['cache-control'] = 'no-cache';
  const secure = url.protocol === 'https:';
  const bare = url.hostname.replace(/^\[|\]$/g, '');
  return new Promise<Opened>((resolve, reject) => {
    let settled = false;
    let closing = false;
    const send = secure ? httpsRequest : httpRequest;
    const request = send(
      {
        hostname: address,
        port: url.port === '' ? undefined : Number(url.port),
        path: `${url.pathname}${url.search}`,
        method: open.request.method,
        agent: false,
        headers: { host: url.host, ...headers, ...(encoded.bytes === undefined ? {} : { 'content-length': String(encoded.bytes.length) }) },
        ...(secure ? { servername: isIP(bare) === 0 ? bare : undefined, rejectUnauthorized: open.settings.insecureTls !== true } : {}),
      },
      (response) => {
        clearTimeout(timer);
        const status = response.statusCode ?? 0;
        const type = String(response.headers['content-type'] ?? '');
        if (status < 200 || status >= 300 || !/^text\/event-stream/i.test(type)) {
          settled = true;
          response.resume();
          request.destroy();
          reject(new RunnerNetworkError(`The server answered ${String(status)}${type === '' ? '' : ` (${type.split(';')[0] ?? type})`} instead of an event stream.`));
          return;
        }
        settled = true;
        const reader = new SseReader((message) => {
          sink.message('in', 'event', message.data, { ...(message.event === undefined ? {} : { event: message.event }), ...(message.eventId === undefined ? {} : { eventId: message.eventId }) });
        });
        response.on('data', (chunk: Buffer) => {
          reader.push(chunk);
        });
        response.on('end', () => {
          sink.closed(closing ? 'Closed from the runner.' : 'The server ended the stream.');
        });
        response.on('error', (error) => {
          sink.closed(closing ? 'Closed from the runner.' : `Error: ${error.message}`);
        });
        response.on('close', () => {
          sink.closed(closing ? 'Closed from the runner.' : 'The server ended the stream.');
        });
        resolve({
          status,
          headers: rawHeaders(response),
          close: () => {
            closing = true;
            request.destroy();
          },
        });
      },
    );
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        request.destroy();
        reject(new RunnerNetworkError('No response before the time limit.'));
      }
    }, timeoutMs);
    request.on('error', (error) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(failure(error, url));
      }
    });
    request.end(encoded.bytes);
  });
}

interface Held {
  session: RunnerLiveSession;
  messages: RunnerLiveMessage[];
  opened: Opened;
}

/** The live connections of one backend. `closeAll` when the backend stops. */
export class LiveClients {
  private readonly held = new Map<string, Held>();
  private pending = 0;
  private readonly policy: OutboundPolicy;
  private readonly now: () => Date;

  constructor(policy: OutboundPolicy, now: () => Date = () => new Date()) {
    this.policy = policy;
    this.now = now;
  }

  /** Opens a connection and answers once it is open, or throws why it could not be (`RunnerSendError`, `RunnerNetworkError`, `LiveLimit`). */
  async open(open: LiveOpen): Promise<RunnerLiveSession> {
    const url = liveUrl(open.request.url, open.kind, this.policy);
    this.makeRoom();
    this.pending += 1;
    try {
      let addresses: string[];
      try {
        addresses = await safeAddresses(url, this.policy);
      } catch (error) {
        throw new RunnerNetworkError(error instanceof Error ? error.message : `Could not find the host ${url.hostname}.`);
      }
      const id = randomUUID();
      const timeoutMs = clampTimeout(open.settings.timeoutMs);
      let holder: Held | undefined;
      const early: Parameters<Sink['message']>[] = [];
      let earlyClose: string | undefined;
      const sink: Sink = {
        message: (...args) => {
          if (holder === undefined) early.push(args);
          else this.add(holder, ...args);
        },
        closed: (reason) => {
          if (holder === undefined) earlyClose ??= reason;
          else this.finish(holder, reason);
        },
      };
      let opened: Opened | undefined;
      let last: Error | undefined;
      for (const address of addresses) {
        try {
          opened = await (open.kind === 'websocket' ? websocketAt : eventStreamAt)(address, url, open, sink, timeoutMs);
          break;
        } catch (error) {
          if (!(error instanceof NotConnected)) throw error;
          last = error;
        }
      }
      if (opened === undefined) throw new RunnerNetworkError(last?.message === 'ECONNREFUSED' ? `Nothing is listening at ${url.host}.` : `Could not connect to ${url.host}${last === undefined ? '' : ` (${last.message})`}.`);
      const shown = new URL(url.href);
      if (open.kind === 'websocket') shown.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      holder = {
        session: { id, kind: open.kind, url: shown.href, state: 'open', openedAt: this.now().toISOString(), status: opened.status, headers: opened.headers, ...(opened.protocol === undefined ? {} : { protocol: opened.protocol }), sent: 0, received: 0, lastSeq: 0 },
        messages: [],
        opened,
      };
      this.held.set(id, holder);
      this.add(holder, 'info', 'info', `Connected to ${shown.href}${opened.protocol === undefined ? '' : ` (${opened.protocol})`}.`);
      for (const args of early) this.add(holder, ...args);
      if (earlyClose !== undefined) this.finish(holder, earlyClose);
      return this.copy(holder.session);
    } finally {
      this.pending -= 1;
    }
  }

  list(): RunnerLiveSession[] {
    return [...this.held.values()].map((holder) => this.copy(holder.session));
  }

  read(id: string, after: number): RunnerLiveRead {
    const holder = this.get(id);
    const first = holder.messages[0]?.seq ?? holder.session.lastSeq + 1;
    return { session: this.copy(holder.session), messages: holder.messages.filter((message) => message.seq > after).map((message) => ({ ...message })), dropped: Math.max(0, first - 1 - after) };
  }

  /** Sends a text message on an open WebSocket. */
  send(id: string, text: string): RunnerLiveMessage {
    const holder = this.get(id);
    if (holder.opened.send === undefined) throw new RunnerSendError('An event stream only receives: there is nothing to send on it.');
    if (holder.session.state !== 'open') throw new RunnerSendError('The connection is closed.');
    if (Buffer.byteLength(text) > MAX_RUNNER_TEXT) throw new RunnerSendError('A message is at most 1 MB.');
    holder.opened.send(text);
    return { ...this.add(holder, 'out', 'text', text) };
  }

  /** Closes a connection and forgets it. */
  close(id: string): void {
    const holder = this.get(id);
    if (holder.session.state === 'open') holder.opened.close();
    this.held.delete(id);
  }

  closeAll(): void {
    for (const holder of this.held.values()) if (holder.session.state === 'open') holder.opened.close();
    this.held.clear();
  }

  private get(id: string): Held {
    const holder = this.held.get(id);
    if (holder === undefined) throw new LiveNotFound(`No live connection "${id}". It may have been closed.`);
    return holder;
  }

  /** Room for one more: the oldest closed connection is forgotten when all places are taken. */
  private makeRoom(): void {
    if (this.held.size + this.pending < MAX_LIVE_SESSIONS) return;
    const closed = [...this.held.values()].find((holder) => holder.session.state === 'closed');
    if (closed === undefined) throw new LiveLimit(`${String(MAX_LIVE_SESSIONS)} live connections are open. Close one first.`);
    this.held.delete(closed.session.id);
  }

  private add(holder: Held, direction: 'in' | 'out' | 'info', type: RunnerLiveMessage['type'], data: Buffer | string, extra: { event?: string; eventId?: string } = {}): RunnerLiveMessage {
    let text: string;
    let truncated = false;
    if (typeof data === 'string') {
      truncated = data.length > MAX_LIVE_MESSAGE;
      text = truncated ? data.slice(0, MAX_LIVE_MESSAGE) : data;
    } else {
      truncated = data.length > MAX_LIVE_MESSAGE;
      const kept = truncated ? data.subarray(0, MAX_LIVE_MESSAGE) : data;
      text = type === 'binary' ? kept.toString('base64') : kept.toString('utf8');
    }
    const session = holder.session;
    session.lastSeq += 1;
    if (direction === 'in') session.received += 1;
    if (direction === 'out') session.sent += 1;
    const message: RunnerLiveMessage = { seq: session.lastSeq, at: this.now().toISOString(), direction, type, data: text, ...extra, ...(truncated ? { truncated: true } : {}) };
    holder.messages.push(message);
    if (holder.messages.length > MAX_LIVE_MESSAGES) holder.messages.splice(0, holder.messages.length - MAX_LIVE_MESSAGES);
    return message;
  }

  private finish(holder: Held, reason: string): void {
    if (holder.session.state === 'closed') return;
    holder.session.state = 'closed';
    holder.session.closedAt = this.now().toISOString();
    holder.session.closeReason = reason;
    this.add(holder, 'info', 'info', reason);
  }

  private copy(session: RunnerLiveSession): RunnerLiveSession {
    return { ...session, headers: session.headers.map((header) => ({ ...header })) };
  }
}
