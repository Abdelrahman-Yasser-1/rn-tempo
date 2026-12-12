import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { problemReply, type Reply } from '../http.ts';
import { closeServer, listenOn, sendReply, type PublicHandler } from '../server.ts';
import { refuseUpgrade } from '../websocket.ts';
import type { ActiveShare, ShareEndReason, ShareExpiry, ShareStatus, ShareVisibility } from '../shared/admin-api.ts';

import { addCookie, clientIp, isSharedPath, keyOf, sameKey, SHARE_COOKIE, SHARE_KEY_HEADER, SHARE_KEY_QUERY, withoutShareCookie } from './gate.ts';
import { ShareError, type ShareProvider, type ShareTunnel } from './provider.ts';
import { TeamRelayProvider, type TeamRelaySettings } from './team-relay.ts';

export const DEFAULT_RATE_LIMIT = 600;
export const MAX_RATE_LIMIT = 6000;

const EXPIRY_MS: Record<ShareExpiry, number | null> = { '1h': 3_600_000, '8h': 8 * 3_600_000, '24h': 24 * 3_600_000, never: null };

export const PUBLIC_WARNING = 'Anyone who finds this address can use the API, with no key.';

export interface ShareSettings {
  visibility: ShareVisibility;
  expiry: ShareExpiry;
  readOnly: boolean;
  rateLimitPerMinute: number;
  /** The team server and the sharing person's team token: required for a team link, and only for one. */
  team?: TeamRelaySettings;
}

export interface ShareManagerOptions {
  provider: ShareProvider;
  /** Answers a request that passed the gate: the backend's public handler. */
  handle: PublicHandler;
  /** The CORS headers for a request (the gate's own refusals carry them too, so a browser can read them). */
  corsHeaders: (req: IncomingMessage) => Record<string, string>;
  /** Makes the provider of a team link (tests pass a stand-in; the default is the team relay). */
  relay?: (settings: TeamRelaySettings) => ShareProvider;
  /** Set when this backend can't be shared (a backend a team server mounts is already reachable through it). */
  unavailable?: string;
  now?: () => number;
}

interface Share {
  settings: Omit<ShareSettings, 'team'>;
  provider: string;
  /** The team server's origin, for a team link. */
  relay: string | null;
  key: string | null;
  tunnel: ShareTunnel;
  listener: Server;
  url: string;
  origin: string;
  startedAt: number;
  expiresAt: number | null;
  requests: number;
  window: { start: number; count: number };
  timer?: NodeJS.Timeout;
  ended: boolean;
}

/** The backend's share link (ADR-019): one at a time, on its own loopback listener that the tunnel points at. */
export class ShareManager {
  private readonly options: ShareManagerOptions;
  private current: Share | undefined;
  private starting = false;
  private closed = false;
  private lastEnded: ShareStatus['lastEnded'] = null;

  constructor(options: ShareManagerOptions) {
    this.options = options;
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  /** The link's own origin, which CORS allows (empty when the backend is not shared). */
  origins(): string[] {
    return this.current === undefined || this.current.ended ? [] : [this.current.origin];
  }

  async status(): Promise<ShareStatus> {
    this.expireIfDue();
    const provider = this.options.unavailable === undefined ? await this.options.provider.status() : { available: false as const, reason: this.options.unavailable };
    return {
      provider: { name: this.options.provider.name, available: provider.available, ...(provider.available ? {} : { reason: provider.reason }) },
      share: this.current === undefined ? null : this.view(this.current),
      lastEnded: this.lastEnded,
    };
  }

  async start(settings: ShareSettings): Promise<ShareStatus> {
    if (this.options.unavailable !== undefined) throw new ShareError(409, this.options.unavailable);
    if (this.closed) throw new ShareError(409, 'The backend is stopping.');
    this.expireIfDue();
    if (this.current !== undefined || this.starting) throw new ShareError(409, 'This backend already has a share link. Revoke it first.');
    if ((settings.visibility === 'team') !== (settings.team !== undefined)) {
      throw new ShareError(400, settings.team === undefined ? 'A team link needs your team server and team token.' : 'Only a team link goes through the team server.');
    }
    const chosen = settings.team === undefined ? this.options.provider : (this.options.relay ?? ((team) => new TeamRelayProvider(team)))(settings.team);
    const provider = await chosen.status();
    if (!provider.available) throw new ShareError(settings.team === undefined ? 503 : 400, provider.reason);
    this.starting = true;
    const listener = createServer((req, res) => this.serve(req, res));
    listener.on('upgrade', (_req, socket) => {
      socket.on('error', () => undefined);
      refuseUpgrade(socket, 403, 'Share links carry HTTP requests only.');
    });
    try {
      const port = await listenOn(listener, 0, '127.0.0.1');
      const tunnel = await chosen.start(`http://127.0.0.1:${String(port)}`);
      if (this.closed) {
        await tunnel.stop();
        throw new ShareError(409, 'The backend is stopping.');
      }
      const url = tunnel.publicUrl.replace(/\/+$/, '');
      const startedAt = this.now();
      const lifetime = EXPIRY_MS[settings.expiry];
      if (settings.visibility === 'team' && tunnel.vouches === undefined) {
        await tunnel.stop();
        throw new ShareError(409, 'This provider cannot check a team sign-in.');
      }
      // The token is the person's own credential: it stays with the provider and is never kept or shown here.
      const { team, ...kept } = settings;
      const share: Share = {
        settings: kept,
        provider: chosen.name,
        relay: team === undefined ? null : new URL(team.server).origin,
        key: settings.visibility === 'private' ? randomBytes(24).toString('base64url') : null,
        tunnel,
        listener,
        url,
        origin: new URL(url).origin,
        startedAt,
        expiresAt: lifetime === null ? null : startedAt + lifetime,
        requests: 0,
        window: { start: startedAt, count: 0 },
        ended: false,
      };
      if (lifetime !== null) {
        share.timer = setTimeout(() => void this.end(share, 'expired'), lifetime);
        share.timer.unref();
      }
      void tunnel.closed.then(() => this.end(share, 'tunnel-closed'));
      this.current = share;
      return await this.status();
    } catch (error) {
      await closeServer(listener);
      throw error;
    } finally {
      this.starting = false;
    }
  }

  /** Revokes the link at once. False when there was none. */
  async revoke(): Promise<boolean> {
    const share = this.current;
    if (share === undefined) return false;
    await this.end(share, 'revoked');
    return true;
  }

  /** Stops the link because the backend stops. */
  async close(): Promise<void> {
    this.closed = true;
    if (this.current !== undefined) await this.end(this.current, 'backend-stopped');
  }

  private expireIfDue(): void {
    const share = this.current;
    if (share !== undefined && !share.ended && share.expiresAt !== null && this.now() >= share.expiresAt) void this.end(share, 'expired');
  }

  private async end(share: Share, reason: ShareEndReason): Promise<void> {
    if (share.ended) return;
    // Refuse at once; the tunnel and the listener close after.
    share.ended = true;
    if (share.timer !== undefined) clearTimeout(share.timer);
    if (this.current === share) this.current = undefined;
    this.lastEnded = { reason, at: new Date(this.now()).toISOString() };
    await Promise.all([share.tunnel.stop(), closeServer(share.listener)]);
  }

  private view(share: Share): ActiveShare {
    const link = share.key === null ? share.url : `${share.url}/?${SHARE_KEY_QUERY}=${share.key}`;
    return {
      url: share.url,
      link,
      provider: share.provider,
      relay: share.relay,
      visibility: share.settings.visibility,
      key: share.key,
      expiry: share.settings.expiry,
      expiresAt: share.expiresAt === null ? null : new Date(share.expiresAt).toISOString(),
      readOnly: share.settings.readOnly,
      rateLimitPerMinute: share.settings.rateLimitPerMinute,
      startedAt: new Date(share.startedAt).toISOString(),
      requests: share.requests,
      ...(share.settings.visibility === 'public' ? { warning: PUBLIC_WARNING } : {}),
    };
  }

  /** The gate in front of the public API, in ADR-019's order. */
  private serve(req: IncomingMessage, res: ServerResponse): void {
    const refuse = (reply: Reply): void => {
      for (const [name, value] of Object.entries(this.options.corsHeaders(req))) res.setHeader(name, value);
      sendReply(res, reply, req.method === 'HEAD');
    };
    const share = this.current;
    if (share === undefined || share.ended) return refuse(problemReply(410, { title: 'Gone', detail: 'This share link has been turned off.' }));
    if (share.expiresAt !== null && this.now() >= share.expiresAt) {
      // The listener closes once this answer is out.
      res.once('finish', () => void this.end(share, 'expired'));
      return refuse(problemReply(410, { title: 'Gone', detail: 'This share link has expired.' }));
    }
    const url = new URL(req.url ?? '/', 'http://share');
    if (!isSharedPath(url.pathname)) return refuse(problemReply(404, { detail: 'Not found.' }));
    const method = req.method ?? 'GET';
    const preflight = method === 'OPTIONS' && req.headers['access-control-request-method'] !== undefined;
    // A CORS preflight carries no key or cookie, so it is answered before the key check.
    const given = preflight ? undefined : keyOf(req, url.searchParams);
    if (!preflight) {
      if (share.settings.visibility === 'private') {
        if (given === undefined) return refuse(problemReply(401, { detail: `This link needs its share key: open the full link, or send the key in the ${SHARE_KEY_HEADER} header.` }));
        if (share.key === null || !sameKey(given.key, share.key)) return refuse(problemReply(401, { detail: 'The share key is wrong.' }));
      } else if (share.settings.visibility === 'team' && share.tunnel.vouches?.(req) !== true) {
        return refuse(problemReply(401, { detail: 'This link needs a team sign-in.' }));
      }
      if (share.settings.readOnly && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
        return refuse(problemReply(405, { title: 'Method Not Allowed', detail: 'This share link is read-only.', headers: { allow: 'GET, HEAD' } }));
      }
    }
    const now = this.now();
    if (now - share.window.start >= 60_000) share.window = { start: now, count: 0 };
    if (share.window.count >= share.settings.rateLimitPerMinute) {
      const wait = Math.max(1, Math.ceil((share.window.start + 60_000 - now) / 1000));
      return refuse(problemReply(429, { title: 'Too Many Requests', detail: 'This share link has had too many requests this minute.', headers: { 'retry-after': String(wait) } }));
    }
    share.window.count += 1;
    share.requests += 1;
    // The key never reaches the backend's endpoints or its request log.
    delete req.headers[SHARE_KEY_HEADER];
    const cookie = withoutShareCookie(req.headers.cookie);
    if (cookie === undefined) delete req.headers.cookie;
    else req.headers.cookie = cookie;
    if (given?.source === 'query') {
      url.searchParams.delete(SHARE_KEY_QUERY);
      const query = url.searchParams.toString();
      req.url = `${url.pathname}${query === '' ? '' : `?${query}`}`;
    }
    if (share.key !== null && given !== undefined && given.source !== 'cookie') {
      const maxAge = share.expiresAt === null ? '' : `; Max-Age=${String(Math.max(1, Math.floor((share.expiresAt - now) / 1000)))}`;
      addCookie(res, `${SHARE_COOKIE}=${share.key}; Path=/; HttpOnly; Secure; SameSite=Lax${maxAge}`);
    }
    this.options.handle(req, res, { scheme: 'https', ip: clientIp(req), source: 'shared' });
  }
}
