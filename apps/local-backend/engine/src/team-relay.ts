import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';

import { WebSocketServer, type RawData, type WebSocket } from 'ws';

import { problemReply, type Reply } from './http.ts';
import type { AccountRow } from './team-store.ts';

/**
 * The team relay (ADR-019, team links). A person's engine connects out to their team server at `/__relay` with their
 * own team token; the server gives the share an address, `/r/<id>/`, and passes every request a signed-in team account
 * sends there through that connection to the engine's share listener, whose gate still applies. Nothing reaches the
 * engine from outside but what the team server let through, and the engine needs no open port.
 *
 * Frames are JSON text: `ready` (server to engine, with the address), `request` (server to engine) and `response`
 * (engine to server), matched by `id`. Bodies travel as base64 and are buffered, so streams are not carried.
 */

export const RELAY_PATH = '/__relay';
/** The header the relay's own engine-side provider proves a vouched request with; anything a visitor sends is dropped. */
export const RELAY_PROOF_HEADER = 'x-tempo-relay-proof';
/** The header a visitor's app or script sends its team token in (the API's own `Authorization` stays the API's). */
export const TEAM_TOKEN_HEADER = 'x-tempo-team-token';
/** The most bytes a request or response body may have through the relay. */
export const MAX_RELAY_BODY = 8 * 1024 * 1024;
/** Relays one account may hold open at once. */
export const MAX_RELAYS_PER_ACCOUNT = 3;
export const RELAY_ID = /^[A-Za-z0-9_-]{22}$/;
const DEFAULT_TIMEOUT_MS = 30_000;

/** Headers that belong to one connection, or that the relay sets itself, and are never passed on. */
const HOP_HEADERS = new Set(['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'host', 'content-length', 'http2-settings']);

export interface RelayRequestFrame {
  type: 'request';
  id: number;
  method: string;
  path: string;
  headers: Record<string, string | string[]>;
  body: string;
}

export interface RelayResponseFrame {
  type: 'response';
  id: number;
  status: number;
  headers: Record<string, string | string[]>;
  body: string;
}

export interface RelayReadyFrame {
  type: 'ready';
  id: string;
  url: string;
}

interface Pending {
  res: ServerResponse;
  timer: NodeJS.Timeout;
}

interface Relay {
  id: string;
  accountId: number;
  socket: WebSocket;
  next: number;
  pending: Map<number, Pending>;
}

export interface RelayHubOptions {
  /** How long a request may wait for the engine's answer. */
  timeoutMs?: number;
}

/** Strips one connection's headers and the given names; keeps the rest as Node gives them. */
export function passHeaders(headers: IncomingMessage['headers'], drop: readonly string[] = []): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  const dropped = new Set(drop.map((name) => name.toLowerCase()));
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (value === undefined || HOP_HEADERS.has(lower) || dropped.has(lower)) continue;
    out[lower] = value;
  }
  return out;
}

export class RelayHub {
  private readonly relays = new Map<string, Relay>();
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: Math.ceil(MAX_RELAY_BODY * 1.4) + 64 * 1024 });
  private readonly timeoutMs: number;

  constructor(options: RelayHubOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  /** How many relays an account holds open. */
  countOf(accountId: number): number {
    let count = 0;
    for (const relay of this.relays.values()) if (relay.accountId === accountId) count += 1;
    return count;
  }

  has(id: string): boolean {
    return this.relays.has(id);
  }

  /** Accepts an engine's connection for `account` (already checked) and tells it its address. */
  accept(req: IncomingMessage, socket: Duplex, head: Buffer, account: AccountRow, baseUrl: (id: string) => string): void {
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      const id = randomBytes(16).toString('base64url');
      const relay: Relay = { id, accountId: account.id, socket: ws, next: 1, pending: new Map() };
      this.relays.set(id, relay);
      ws.on('message', (data, binary) => this.onMessage(relay, data, binary));
      ws.on('close', () => this.drop(relay));
      ws.on('error', () => ws.terminate());
      const ready: RelayReadyFrame = { type: 'ready', id, url: baseUrl(id) };
      ws.send(JSON.stringify(ready));
    });
  }

  /**
   * Passes a visitor's request to relay `id`. `path` is the part after `/r/<id>`; `headers` are already stripped of the
   * team sign-in. Answers 502 when the engine is gone and 504 when it does not answer in time.
   */
  forward(id: string, req: IncomingMessage, res: ServerResponse, path: string, headers: Record<string, string | string[]>, body: Buffer, reply: (res: ServerResponse, answer: Reply) => void): void {
    const relay = this.relays.get(id);
    if (relay === undefined) return reply(res, problemReply(404, { detail: 'This team link is not open (the person sharing it may have stopped).' }));
    const frameId = relay.next;
    relay.next += 1;
    const timer = setTimeout(() => {
      if (relay.pending.delete(frameId)) reply(res, problemReply(504, { title: 'Gateway Timeout', detail: 'The shared backend did not answer in time.' }));
    }, this.timeoutMs);
    timer.unref();
    relay.pending.set(frameId, { res, timer });
    res.once('close', () => {
      const left = relay.pending.get(frameId);
      if (left?.res === res) {
        clearTimeout(left.timer);
        relay.pending.delete(frameId);
      }
    });
    const frame: RelayRequestFrame = { type: 'request', id: frameId, method: req.method ?? 'GET', path, headers, body: body.toString('base64') };
    relay.socket.send(JSON.stringify(frame), (error) => {
      if (error === undefined || error === null) return;
      const left = relay.pending.get(frameId);
      if (left === undefined) return;
      clearTimeout(left.timer);
      relay.pending.delete(frameId);
      reply(res, problemReply(502, { title: 'Bad Gateway', detail: 'The shared backend could not be reached.' }));
    });
  }

  /** Closes every relay (the server stops). */
  closeAll(): void {
    for (const relay of [...this.relays.values()]) relay.socket.terminate();
    this.wss.close();
  }

  private onMessage(relay: Relay, data: RawData, binary: boolean): void {
    if (binary) return;
    let frame: Partial<RelayResponseFrame>;
    try {
      frame = JSON.parse(Buffer.isBuffer(data) ? data.toString('utf8') : Buffer.concat(Array.isArray(data) ? data : [Buffer.from(data)]).toString('utf8')) as Partial<RelayResponseFrame>;
    } catch {
      return;
    }
    if (frame.type !== 'response' || typeof frame.id !== 'number') return;
    const pending = relay.pending.get(frame.id);
    if (pending === undefined) return;
    relay.pending.delete(frame.id);
    clearTimeout(pending.timer);
    const { res } = pending;
    const status = typeof frame.status === 'number' && Number.isInteger(frame.status) && frame.status >= 200 && frame.status <= 599 ? frame.status : 502;
    const body = typeof frame.body === 'string' ? Buffer.from(frame.body, 'base64') : Buffer.alloc(0);
    if (body.length > MAX_RELAY_BODY) {
      res.writeHead(502, { 'content-type': 'application/problem+json' });
      res.end(JSON.stringify({ title: 'Bad Gateway', status: 502, detail: 'The shared backend answered with too large a body.' }));
      return;
    }
    const headers: Record<string, string | string[]> = {};
    for (const [name, value] of Object.entries(frame.headers ?? {})) {
      const lower = name.toLowerCase();
      if (HOP_HEADERS.has(lower) || !/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(lower)) continue;
      if (typeof value === 'string' && !/[\r\n]/.test(value)) headers[lower] = value;
      else if (Array.isArray(value) && value.every((item) => typeof item === 'string' && !/[\r\n]/.test(item))) headers[lower] = value;
    }
    headers['content-length'] = String(body.length);
    try {
      res.writeHead(status, headers);
      res.end(body);
    } catch {
      res.destroy();
    }
  }

  private drop(relay: Relay): void {
    if (this.relays.get(relay.id) !== relay) return;
    this.relays.delete(relay.id);
    for (const { res, timer } of relay.pending.values()) {
      clearTimeout(timer);
      if (!res.headersSent) {
        res.writeHead(502, { 'content-type': 'application/problem+json' });
        res.end(JSON.stringify({ title: 'Bad Gateway', status: 502, detail: 'The shared backend went away.' }));
      }
    }
    relay.pending.clear();
  }
}

/** A request body as bytes, up to `max`; `undefined` when it is larger or the request breaks off. */
export function readRawBody(req: IncomingMessage, max = MAX_RELAY_BODY): Promise<Buffer | undefined> {
  return new Promise((resolveBody) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let over = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > max) over = true;
      else chunks.push(chunk);
    });
    req.on('end', () => resolveBody(over ? undefined : Buffer.concat(chunks)));
    req.on('error', () => resolveBody(undefined));
  });
}

/** A `Cookie` header without one cookie; `undefined` when nothing is left. */
export function withoutCookie(header: string | undefined, name: string): string | undefined {
  if (header === undefined) return undefined;
  const kept = header.split(';').map((part) => part.trim()).filter((part) => part !== '' && part.slice(0, Math.max(part.indexOf('='), 0)).trim() !== name);
  return kept.length === 0 ? undefined : kept.join('; ');
}
