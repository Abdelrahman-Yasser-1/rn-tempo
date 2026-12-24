import { createServer, type AddressInfo, type Socket } from 'node:net';

import type { PGlite } from '@electric-sql/pglite';

/** Requests before the first real message, told apart by their number. We have neither to offer. */
const ENCRYPTION_REQUESTS = new Set([80877103, 80877104]);
const CANCEL_REQUEST = 80877102;
const TERMINATE = 'X'.charCodeAt(0);
const SYNC = Uint8Array.of('S'.charCodeAt(0), 0, 0, 0, 4);
/** `ReadyForQuery`, outside a transaction: the last bytes of a complete answer. */
const IDLE = Buffer.from([...Buffer.from('Z'), 0, 0, 0, 5, ...Buffer.from('I')]);

/**
 * Lets several PostgreSQL clients use one PGlite, which can do only one thing at a time. A client
 * keeps it from the first message of a request, or of a transaction, until the database is idle.
 *
 * This replaces `@electric-sql/pglite-socket` 0.3.5, which mixes the messages of two clients when one
 * is in a transaction. They then hang, or fail with "unnamed prepared statement does not exist".
 */
export async function servePglite(pglite: PGlite, port: number) {
  const open = new Map<Socket, Promise<void>>();
  let turn = Promise.resolve();

  async function takeTurn(): Promise<() => void> {
    const previous = turn;
    const { promise, resolve } = Promise.withResolvers<undefined>();
    turn = promise;
    await previous;
    return () => {
      resolve(undefined);
    };
  }

  async function serve(socket: Socket): Promise<void> {
    let buffer = Buffer.alloc(0);
    let isStarted = false;
    let endTurn: (() => void) | undefined;
    try {
      // Leaving the loop of a plain socket destroys it with an error, also after a goodbye.
      const chunks = socket.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>;
      for await (const chunk of chunks) {
        buffer = Buffer.concat([buffer, chunk]);
        for (;;) {
          // The first message has no type byte in front of its length.
          const lengthAt = isStarted ? 1 : 0;
          if (buffer.length < lengthAt + 4) {
            break;
          }
          const length = lengthAt + buffer.readInt32BE(lengthAt);
          if (buffer.length < length) {
            break;
          }
          const message = Uint8Array.from(buffer.subarray(0, length));
          if (!isStarted) {
            const code = buffer.readInt32BE(4);
            if (code === CANCEL_REQUEST) {
              return;
            }
            isStarted = !ENCRYPTION_REQUESTS.has(code);
          } else if (message[0] === TERMINATE) {
            return;
          }
          buffer = buffer.subarray(length);
          if (!isStarted) {
            socket.write('N');
            continue;
          }
          endTurn ??= await takeTurn();
          const answer = await pglite.runExclusive(() => pglite.execProtocolRaw(message));
          socket.write(answer);
          if (IDLE.equals(answer.subarray(-IDLE.length))) {
            endTurn();
            endTurn = undefined;
          }
        }
      }
    } catch (error) {
      // A client that goes away without saying so is no problem of the others.
      if (!socket.destroyed) {
        throw error;
      }
    } finally {
      if (endTurn) {
        await pglite.runExclusive(() => pglite.execProtocolRaw(SYNC));
        await pglite.exec('ROLLBACK');
        endTurn();
      }
      socket.destroy();
      open.delete(socket);
    }
  }

  const server = createServer({ noDelay: true }, (socket) => {
    open.set(socket, serve(socket));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    port: (server.address() as AddressInfo).port,
    async stop(): Promise<void> {
      server.close();
      const running = [...open.values()];
      for (const socket of open.keys()) {
        socket.destroy();
      }
      await Promise.all(running);
    },
  };
}
