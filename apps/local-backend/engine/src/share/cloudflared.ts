import { spawn, type ChildProcess } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, join } from 'node:path';

import { ShareError, type ProviderStatus, type ShareProvider, type ShareTunnel } from './provider.ts';

/** The address a quick tunnel prints once it is up. */
const QUICK_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/;

export const NOT_INSTALLED = 'cloudflared is not installed. Install it from Cloudflare, then try again.';

export interface CloudflaredOptions {
  /** Where to look for the program; defaults to the `PATH` of the engine. */
  path?: string;
  /** How long to wait for the public address, in milliseconds (default 30 s). */
  startTimeoutMs?: number;
}

/** Finds an executable `cloudflared` on the path. The engine never downloads or bundles it (ADR-019). */
export function findCloudflared(path = process.env.PATH ?? ''): string | undefined {
  const names = process.platform === 'win32' ? ['cloudflared.exe'] : ['cloudflared'];
  for (const dir of path.split(delimiter)) {
    if (dir === '') continue;
    for (const name of names) {
      const file = join(dir, name);
      try {
        if (!statSync(file).isFile()) continue;
        accessSync(file, constants.X_OK);
        return file;
      } catch {
        // Not here: try the next folder.
      }
    }
  }
  return undefined;
}

/** Cloudflare quick tunnels: no account, a new `trycloudflare.com` address each time. */
export class CloudflaredProvider implements ShareProvider {
  readonly name = 'cloudflared';
  private readonly options: CloudflaredOptions;

  constructor(options: CloudflaredOptions = {}) {
    this.options = options;
  }

  status(): Promise<ProviderStatus> {
    return Promise.resolve(findCloudflared(this.options.path) === undefined ? { available: false, reason: NOT_INSTALLED } : { available: true });
  }

  start(origin: string): Promise<ShareTunnel> {
    const program = findCloudflared(this.options.path);
    if (program === undefined) return Promise.reject(new ShareError(503, NOT_INSTALLED));
    const child = spawn(program, ['tunnel', '--no-autoupdate', '--url', origin], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    return waitForUrl(child, this.options.startTimeoutMs ?? 30_000);
  }
}

function waitForUrl(child: ChildProcess, timeoutMs: number): Promise<ShareTunnel> {
  return new Promise((resolveTunnel, reject) => {
    let settled = false;
    let stopping = false;
    let buffered = '';
    let markClosed: (reason: string) => void = () => undefined;
    const closed = new Promise<string>((resolveClosed) => {
      markClosed = resolveClosed;
    });
    const fail = (message: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      reject(new ShareError(502, message));
    };
    const timer = setTimeout(() => fail(`cloudflared did not give a public address within ${String(Math.round(timeoutMs / 1000))} seconds.`), timeoutMs);
    const read = (chunk: Buffer): void => {
      if (settled) return;
      // Keep only the tail, so a chatty program cannot grow the buffer without end.
      buffered = (buffered + chunk.toString('utf8')).slice(-4096);
      const found = QUICK_URL.exec(buffered);
      if (found === null) return;
      settled = true;
      clearTimeout(timer);
      const exited = new Promise<void>((done) => {
        if (child.exitCode !== null || child.signalCode !== null) done();
        else child.once('exit', () => done());
      });
      resolveTunnel({
        publicUrl: found[0],
        closed,
        stop: async () => {
          stopping = true;
          if (child.exitCode === null && child.signalCode === null) child.kill();
          await exited;
        },
      });
    };
    child.stdout?.on('data', read);
    child.stderr?.on('data', read);
    child.once('error', (error) => fail(`cloudflared could not start: ${error.message}`));
    child.once('exit', (code) => {
      if (!settled) {
        fail(`cloudflared stopped before it gave a public address (exit code ${String(code)}).`);
        return;
      }
      if (!stopping) markClosed(`cloudflared stopped (exit code ${String(code)}).`);
    });
  });
}
