/**
 * A share provider opens a public tunnel to a local address (ADR-019). The default is Cloudflare quick tunnels; the
 * team relay will be another provider. The engine depends only on this interface, so the default can change.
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
}

export class ShareError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ShareError';
    this.status = status;
  }
}
