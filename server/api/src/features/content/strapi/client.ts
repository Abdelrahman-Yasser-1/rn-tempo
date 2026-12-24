import type { Logger } from 'pino';

import type { Clock } from '../../../shared/clock.ts';
import { Problem } from '../../../shared/problem.ts';

export type StrapiSettings = Readonly<{ url: string; token: string }>;

/** A new text reaches the app after this time at the latest. */
const FRESH_MS = 30_000;
/** The address of a page is public input, so the number of kept answers needs a limit. */
const MAX_ANSWERS = 200;
const TIMEOUT_MS = 5000;

type Answer = Readonly<{ at: number; body: unknown }>;
type Picture = Readonly<{ type: string; bytes: Uint8Array }>;

/**
 * Reads from Strapi, and keeps every answer for a short time. While Strapi is down or restarts, the app
 * gets the last good answer.
 */
export function createStrapiClient(
  { url, token }: StrapiSettings,
  { clock, logger }: Readonly<{ clock: Clock; logger: Logger }>,
) {
  const answers = new Map<string, Answer>();

  async function load(address: URL): Promise<unknown> {
    const reply = await fetch(address, {
      headers: { Authorization: `Bearer ${token}` },
      // The token must not follow to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!reply.ok) {
      throw new Error(`Strapi answered ${reply.status}`);
    }
    return reply.json();
  }

  function keep(key: string, body: unknown): void {
    // To the end of the map, so the first ones are those that nobody asked for lately.
    answers.delete(key);
    answers.set(key, { at: clock().getTime(), body });
    for (const oldest of answers.keys()) {
      if (answers.size <= MAX_ANSWERS) {
        break;
      }
      answers.delete(oldest);
    }
  }

  return {
    async read(path: string, query: Readonly<Record<string, string>>): Promise<unknown> {
      const address = new URL(`/api/${path}`, url);
      address.search = new URLSearchParams(query).toString();
      const known = answers.get(address.href);
      if (known && clock().getTime() - known.at < FRESH_MS) {
        return known.body;
      }
      try {
        const body = await load(address);
        keep(address.href, body);
        return body;
      } catch (error) {
        logger.warn({ err: error, path, hasOldAnswer: known !== undefined }, 'cannot read strapi');
        if (known) {
          // Kept as if it were new: the next requests do not wait for Strapi either.
          keep(address.href, known.body);
          return known.body;
        }
        throw new Problem(503, 'The content is not available');
      }
    },

    /** A picture that somebody uploaded in Strapi, or `undefined` when there is none. */
    async picture(name: string): Promise<Picture | undefined> {
      try {
        const reply = await fetch(new URL(`/uploads/${name}`, url), {
          redirect: 'error',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (reply.ok) {
          // All of it now: a slow phone must not run into the time limit.
          return {
            type: reply.headers.get('content-type') ?? '',
            bytes: new Uint8Array(await reply.arrayBuffer()),
          };
        }
        await reply.body?.cancel();
        if (reply.status === 404) {
          return undefined;
        }
        throw new Error(`Strapi answered ${reply.status}`);
      } catch (error) {
        logger.warn({ err: error }, 'cannot read a picture from strapi');
        throw new Problem(503, 'The picture is not available');
      }
    },
  };
}

export type StrapiClient = ReturnType<typeof createStrapiClient>;
