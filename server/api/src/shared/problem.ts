import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import type { Logger } from 'pino';

import { isDatabaseDown } from './database-errors.ts';

export type FieldError = { path: string; message: string };

/** An expected failure. It becomes an `application/problem+json` response (RFC 9457). */
export class Problem extends Error {
  readonly status: number;
  readonly detail: string | undefined;
  readonly errors: readonly FieldError[] | undefined;

  constructor(
    status: number,
    title: string,
    options: Readonly<{ detail?: string; errors?: readonly FieldError[] }> = {},
  ) {
    super(title);
    this.name = 'Problem';
    this.status = status;
    this.detail = options.detail;
    this.errors = options.errors;
  }
}

function send(response: Response, problem: Problem): void {
  if (problem.status === 401) {
    response.set('WWW-Authenticate', 'Bearer');
  }
  response
    .status(problem.status)
    .type('application/problem+json')
    .send(
      JSON.stringify({
        type: 'about:blank',
        title: problem.message,
        status: problem.status,
        detail: problem.detail,
        errors: problem.errors,
      }),
    );
}

/** Errors of Express itself (bad JSON, a body that is too large) carry a 4xx `status`. */
function fromExpress(error: unknown): Problem | undefined {
  if (!(error instanceof Error) || !('status' in error) || typeof error.status !== 'number') {
    return undefined;
  }
  if (error.status < 400 || error.status > 499) {
    return undefined;
  }
  return new Problem(
    error.status,
    error.status === 413 ? 'The request body is too large' : 'The request cannot be read',
  );
}

export const notFound: RequestHandler = () => {
  throw new Problem(404, 'Not found');
};

/** Turns everything a handler throws into a problem. Unexpected errors are logged and hidden. */
export function problemHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const known = error instanceof Problem ? error : fromExpress(error);
    if (known) {
      send(response, known);
      return;
    }
    logger.error({ err: error, requestId: response.getHeader('x-request-id') }, 'request failed');
    send(
      response,
      isDatabaseDown(error)
        ? new Problem(503, 'The service is not available')
        : new Problem(500, 'Something went wrong'),
    );
  };
}
