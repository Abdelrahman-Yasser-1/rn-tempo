/** How many requests of this test file have no answer yet. In Jest, `fetch` carries all of them. */
let running = 0;

/** Wraps `fetch`. Call it once per test file. */
export function trackRequests(): void {
  const send = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    running += 1;
    try {
      return await send(...args);
    } finally {
      running -= 1;
    }
  };
}

/**
 * Waits for the requests that the last test left behind. The backend stops after it, and Node crashes on a connection
 * that is cut off at the wrong moment. The limit is for a request that a test never answers.
 */
export async function settleRequests(limitMs = 2000): Promise<void> {
  const end = Date.now() + limitMs;
  do {
    // Wait at least once: the client starts a request a moment after the call.
    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });
  } while (running > 0 && Date.now() < end);
}
