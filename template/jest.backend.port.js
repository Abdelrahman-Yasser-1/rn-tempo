const { execFileSync } = require('node:child_process');

/** Below the ports that Linux (32768) and macOS (49152) hand out by themselves, to connections among others. */
const FIRST_PORT = 20000;
const LAST_PORT = 31999;
/** More than the test workers of one run. */
const STEP = 100;

/**
 * Where to look for a port. Test files run at the same time in workers, and the backend of a file starts a moment after
 * its port was chosen. So no two workers of a run look at the same ports, and two runs at once rarely do.
 */
function candidatePorts(run = process.ppid, worker = Number(process.env.JEST_WORKER_ID ?? 1)) {
  const blocks = Math.floor((LAST_PORT - FIRST_PORT + 1) / STEP);
  return Array.from(
    { length: 20 },
    (_, attempt) => FIRST_PORT + ((run + attempt) % blocks) * STEP + (worker % STEP),
  );
}

/** The first of these ports that nothing listens on. Needs its own process, because the caller cannot wait. */
function firstFreePort(ports) {
  const script = `
    const ports = process.argv.slice(1).map(Number);
    const next = () => {
      const port = ports.shift();
      if (port === undefined) throw new Error('No free port for the test backend');
      const server = require('node:net').createServer();
      server.once('error', next);
      server.listen(port, '127.0.0.1', () => { process.stdout.write(String(port)); server.close(); });
    };
    next();`;
  return Number(
    execFileSync(process.execPath, ['-e', script, ...ports.map(String)], { encoding: 'utf8' }),
  );
}

/**
 * The port of this test file's backend, picked once per file (the cache lives on globalThis, which jest.resetModules keeps).
 * Modules read API_BASE_URL when they are imported, which is before the backend has started, so the address has to be
 * known up front: __mocks__/react-native-config.js builds the URL from this port and jest.backend.setup.js starts the
 * backend on it.
 */
function backendPort() {
  globalThis.tempoTestBackendPort ??= firstFreePort(candidatePorts());
  return globalThis.tempoTestBackendPort;
}

module.exports = { backendPort, candidatePorts, firstFreePort };
