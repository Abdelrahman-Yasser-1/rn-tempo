import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';
import { pino, type DestinationStream, type Logger } from 'pino';

import type { Env } from './env.ts';

const EMAIL = /[^\s@"'()=<>]+@[^\s@"'()=<>]+/g;
const LONG_NUMBER = /\+?\d[\d\s-]{5,}\d/g;
const REQUEST_ID = /^[\w-]{8,64}$/;

/** Removes email addresses, phone numbers and codes from a text that somebody else wrote. */
function scrub(text: string): string {
  return text.replace(EMAIL, '[email]').replace(LONG_NUMBER, '[number]');
}

/**
 * Keeps only what helps to find the fault. A database error carries the offending row in `detail`,
 * so its fields are never copied as a whole.
 */
function describeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) {
    return { type: typeof error };
  }
  const { sqlState, constraint } = error as { sqlState?: unknown; constraint?: unknown };
  return {
    type: error.name,
    message: scrub(error.message),
    stack: error.stack
      ?.split('\n')
      .filter((line) => line.startsWith('    at '))
      .join('\n'),
    sqlState,
    constraint,
  };
}

/** JSON logs on stdout. Never pass a request body, a header or a query string to it. */
export function createLogger(env: Pick<Env, 'LOG_LEVEL'>, destination?: DestinationStream): Logger {
  return pino(
    {
      level: env.LOG_LEVEL,
      base: null,
      timestamp: pino.stdTimeFunctions.isoTime,
      serializers: { err: describeError },
    },
    destination,
  );
}

/** One line per request: the route pattern, not the URL, because a URL can hold personal data. */
export function requestLog(logger: Logger): RequestHandler {
  return (request, response, next) => {
    const given = request.get('x-request-id');
    const requestId = given !== undefined && REQUEST_ID.test(given) ? given : randomUUID();
    const start = performance.now();
    response.setHeader('x-request-id', requestId);
    response.on('finish', () => {
      const route: unknown = (request.route as { path?: unknown } | undefined)?.path;
      logger.info(
        {
          requestId,
          method: request.method,
          route: typeof route === 'string' ? request.baseUrl + route : null,
          status: response.statusCode,
          ms: Math.round(performance.now() - start),
        },
        'request',
      );
    });
    next();
  };
}
