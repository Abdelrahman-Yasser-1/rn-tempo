/**
 * A share provider opens a public tunnel to a local address (ADR-019). The default is Cloudflare quick tunnels; the
 * team relay (`team-relay.ts`) is the provider for team links. The engine depends only on this interface, so the default can change.
 */
export interface ShareProvider {
  /** A short name for the app and the logs, for example `cloudflared`. */
  readonly name: string;
  /** Whether the provider can run on this machine now. */
  status(): Promise<ProviderStatus>;
  /** Opens a tunnel to `origin` (`http://127.0.0.1:<port>`). Rejects when no public URL comes back. */
  start(origin: string): Promise<ShareTunnel>;
}

export type ProviderStatus = { available: true } | { available: false; reason: string };

export interface ShareTunnel {
  /** The public address, `https://...` with no trailing slash. */
  readonly publicUrl: string;
  /** Closes the tunnel. Safe to call twice. */
  stop(): Promise<void>;
  /** Settles when the tunnel ends by itself (the provider's program quit), with the reason; never after `stop()`. */
  readonly closed: Promise<string>;
  /**
   * True when a request came through this tunnel after its provider checked a team sign-in. Only the team relay has
   * it; a team link refuses every request it does not vouch for.
   */
  vouches?(req: import('node:http').IncomingMessage): boolean;
}

export class ShareError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ShareError';
    this.status = status;
  }
}
