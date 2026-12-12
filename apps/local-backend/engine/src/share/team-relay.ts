import { randomBytes, timingSafeEqual } from 'node:crypto';
import { request as httpRequest, type IncomingMessage } from 'node:http';

import { WebSocket, type RawData } from 'ws';

import { MAX_RELAY_BODY, RELAY_PATH, RELAY_PROOF_HEADER, type RelayReadyFrame, type RelayRequestFrame, type RelayResponseFrame } from '../team-relay.ts';
import { looksLikeTeamToken } from '../team-tokens.ts';

import { ShareError, type ProviderStatus, type ShareProvider, type ShareTunnel } from './provider.ts';

export interface TeamRelaySettings {
  /** The team server's address, for example `https://mockyard.example.com`. */
  server: string;
  /** The sharing person's own team token (`tlt_...`). Kept in memory for the share's life only. */
  token: string;
}

export interface TeamRelayOptions extends TeamRelaySettings {
  /** How long to wait for the team server to give the link its address (default 15 s). */
  startTimeoutMs?: number;
}

/** Loopback names, where plain HTTP is allowed (a team server on this machine, and the tests). */
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** Why a team server address can't carry a token, or `undefined` when it can. */
export function relayServerProblem(server: string): string | undefined {
  let url: URL;
  try {
    url = new URL(server);
  } catch {
    return 'The team server address is not a valid URL.';
  }
  if (url.username !== '' || url.password !== '') return 'The team server address must not hold a user name or password.';
  if (url.protocol === 'https:') return undefined;
  if (url.protocol === 'http:' && LOOPBACK.has(url.hostname)) return undefined;
  return 'The team server address must use https, so the team token is never sent in the clear.';
}

const sameBytes = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/**
 * The team relay provider (ADR-019, team links): connects out to the person's own team server, which serves the link
 * at `/r/<id>/` to signed-in team accounts only and passes their requests over this connection. Every request it passes
 * to the share listener carries a proof made for this tunnel, which is how the share gate knows a team sign-in was
 * checked; a request without it, from anywhere else, is refused.
 */
export class TeamRelayProvider implements ShareProvider {
  readonly name = 'team-relay';
  private readonly options: TeamRelayOptions;

  constructor(options: TeamRelayOptions) {
    this.options = options;
  }

  status(): Promise<ProviderStatus> {
    const problem = relayServerProblem(this.options.server) ?? (looksLikeTeamToken(this.options.token) ? undefined : 'That is not a team token. Make one on your team server, under your profile.');
    return Promise.resolve(problem === undefined ? { available: true } : { available: false, reason: problem });
  }

  start(origin: string): Promise<ShareTunnel> {
    const base = new URL(this.options.server);
    const target = new URL(RELAY_PATH, base);
    target.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
    const proof = randomBytes(24).toString('base64url');
    const socket = new WebSocket(target, { headers: { authorization: `Bearer ${this.options.token}` }, maxPayload: Math.ceil(MAX_RELAY_BODY * 1.4) + 64 * 1024, followRedirects: false });
    return new Promise<ShareTunnel>((resolveStart, rejectStart) => {
      let ready = false;
      let stopped = false;
      let settleClosed: (reason: string) => void = () => undefined;
      const closed = new Promise<string>((resolve) => {
        settleClosed = resolve;
      });
      const fail = (error: ShareError): void => {
        if (ready) return;
        ready = true;
        clearTimeout(timer);
        socket.terminate();
        rejectStart(error);
      };
      const timer = setTimeout(() => fail(new ShareError(502, 'The team server did not answer in time.')), this.options.startTimeoutMs ?? 15_000);
      timer.unref();
      socket.on('unexpected-response', (_req, res) => {
        const status = res.statusCode ?? 0;
        res.resume();
        fail(new ShareError(502, status === 401 ? 'The team server did not accept the team token.' : status === 429 ? 'You already share as many team links as the team server allows. Stop one first.' : `The team server refused the connection (${String(status)}).`));
      });
      socket.on('error', (error) => fail(new ShareError(502, `The team server could not be reached: ${error.message}`)));
      socket.on('close', () => {
        clearTimeout(timer);
        fail(new ShareError(502, 'The team server closed the connection.'));
        if (!stopped) settleClosed('The team server closed the connection.');
      });
      socket.on('message', (data: RawData, binary: boolean) => {
        if (binary) return;
        let frame: Partial<RelayReadyFrame | RelayRequestFrame>;
        try {
          frame = JSON.parse(rawText(data)) as Partial<RelayReadyFrame | RelayRequestFrame>;
        } catch {
          return;
        }
        if (frame.type === 'ready' && !ready && typeof frame.url === 'string') {
          ready = true;
          clearTimeout(timer);
          const tunnel: ShareTunnel & { vouches: (req: IncomingMessage) => boolean } = {
            publicUrl: frame.url.replace(/\/+$/, ''),
            closed,
            stop: () => {
              stopped = true;
              if (socket.readyState === WebSocket.CLOSED) return Promise.resolve();
              return new Promise<void>((resolveStop) => {
                socket.once('close', () => resolveStop());
                socket.close();
                setTimeout(() => {
                  socket.terminate();
                  resolveStop();
                }, 2000).unref();
              });
            },
            vouches: (req) => {
              const given = req.headers[RELAY_PROOF_HEADER];
              delete req.headers[RELAY_PROOF_HEADER];
              return typeof given === 'string' && sameBytes(given, proof);
            },
          };
          resolveStart(tunnel);
          return;
        }
        if (frame.type === 'request' && ready) void pass(origin, frame as RelayRequestFrame, proof).then((answer) => socket.send(JSON.stringify(answer)));
      });
    });
  }
}

function rawText(data: RawData): string {
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data).toString('utf8');
}

/** Sends one relayed request to the share listener and returns its answer as a frame. */
function pass(origin: string, frame: RelayRequestFrame, proof: string): Promise<RelayResponseFrame> {
  const problem = (status: number, detail: string): RelayResponseFrame => ({
    type: 'response',
    id: frame.id,
    status,
    headers: { 'content-type': 'application/problem+json' },
    body: Buffer.from(JSON.stringify({ status, detail })).toString('base64'),
  });
  const path = typeof frame.path === 'string' && frame.path.startsWith('/') ? frame.path : '/';
  const method = typeof frame.method === 'string' && /^[A-Z]{1,16}$/.test(frame.method) ? frame.method : 'GET';
  const body = typeof frame.body === 'string' ? Buffer.from(frame.body, 'base64') : Buffer.alloc(0);
  const headers: Record<string, string | string[]> = {};
  for (const [name, value] of Object.entries(frame.headers ?? {})) {
    if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name)) continue;
    if (typeof value === 'string' || (Array.isArray(value) && value.every((item) => typeof item === 'string'))) headers[name] = value;
  }
  headers[RELAY_PROOF_HEADER] = proof;
  headers['content-length'] = String(body.length);
  return new Promise((resolve) => {
    const req = httpRequest(new URL(path, origin), { method, headers }, (res) => {
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size <= MAX_RELAY_BODY) chunks.push(chunk);
      });
      res.on('end', () => {
        if (size > MAX_RELAY_BODY) return resolve(problem(502, 'The backend answered with too large a body for a team link.'));
        const out: Record<string, string | string[]> = {};
        for (const [name, value] of Object.entries(res.headers)) if (value !== undefined) out[name] = value;
        resolve({ type: 'response', id: frame.id, status: res.statusCode ?? 502, headers: out, body: Buffer.concat(chunks).toString('base64') });
      });
      res.on('error', () => resolve(problem(502, 'The backend stopped answering.')));
    });
    req.on('error', () => resolve(problem(502, 'The backend could not be reached.')));
    req.end(body);
  });
}
