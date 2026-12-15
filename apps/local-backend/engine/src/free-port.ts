import { createServer } from 'node:net';

/** Whether one address accepts a listener on the port (and lets go of it again). */
function bindable(port: number, host: string): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, host, () => probe.close(() => done(true)));
  });
}

/**
 * True when nothing listens on the port, on the addresses a backend uses: every address (`listenOnNetwork`) and this
 * computer only. Some systems let one bind beside the other, so both are tried.
 */
export async function portFree(port: number): Promise<boolean> {
  return (await bindable(port, '0.0.0.0')) && (await bindable(port, '127.0.0.1'));
}

/**
 * The first port from `from` up that is not in `taken` and that nothing listens on. `taken` holds the ports of backends
 * that are registered but not running, so a second backend never gets the port of a stopped one.
 */
export async function nextFreePort(from: number, taken: ReadonlySet<number> = new Set()): Promise<number> {
  for (let port = Math.max(from, 1); port <= 65_535; port += 1) {
    if (!taken.has(port) && (await portFree(port))) return port;
  }
  throw new Error('No free port found.');
}
