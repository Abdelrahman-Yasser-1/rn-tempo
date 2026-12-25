import type { Request, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';

import { Problem } from './problem.ts';

const WINDOW_MS = 15 * 60 * 1000;

type Options = Readonly<{
  /** Counts only what was refused. The other way round is unsafe: who hangs up early is not counted. */
  failuresOnly?: boolean;
  windowMs?: number;
  /** Who is counted. Without it, the address. */
  keyOf?: (request: Request) => Promise<string>;
}>;

/**
 * Allows `limit` requests in 15 minutes for each address, counted in this process: two API instances
 * allow twice as many. `failuresOnly` keeps an office behind one address from locking itself out.
 */
export function limitRequests(
  limit: number,
  { failuresOnly = false, windowMs = WINDOW_MS, keyOf }: Options = {},
): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    ...(keyOf && { keyGenerator: keyOf }),
    skipSuccessfulRequests: failuresOnly,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, _response, next) => {
      next(new Problem(429, 'Too many requests. Try again later'));
    },
  });
}
