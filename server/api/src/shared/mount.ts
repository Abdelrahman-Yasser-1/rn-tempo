import type { Request, RequestHandler, Router } from 'express';
import type { z } from 'zod';

import type { AppAccess, Endpoint, Input, Schema } from '../contract/endpoint.ts';
import { readBody } from './body.ts';
import { Problem } from './problem.ts';

/** The person who sent the request, and the session their token belongs to. */
export type SessionUser = { id: number; sessionId: string };

export type HandlerInput<A, P, Q, B> = {
  params: Input<P>;
  query: Input<Q>;
  body: Input<B>;
  user: A extends 'user' ? SessionUser : undefined;
  request: Request;
};

export type Authenticate = (request: Request) => Promise<SessionUser>;

export function read(schema: Schema | undefined, value: unknown): unknown {
  if (!schema) {
    return undefined;
  }
  const result = schema.safeParse(value ?? {});
  if (result.success) {
    return result.data;
  }
  throw new Problem(400, 'The request is not valid', {
    errors: result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
  });
}

/**
 * Connects endpoints to their handlers. The reply goes through the response schema, which drops every
 * field it does not name: a column that is added to a table later cannot leak.
 */
export function createMount(router: Router, authenticate: Authenticate) {
  return function mount<
    A extends AppAccess,
    P extends Schema | undefined,
    Q extends Schema | undefined,
    B extends Schema | undefined,
    R extends Schema,
  >(
    endpoint: Endpoint<A, P, Q, B, R>,
    handle: (input: HandlerInput<A, P, Q, B>) => Promise<z.input<R>>,
    ...before: readonly RequestHandler[]
  ): void {
    const note: RequestHandler = (request, response, next) => {
      response.locals['route'] = request.baseUrl + endpoint.path;
      next();
    };
    router[endpoint.method](endpoint.path, note, ...before, async (request, response) => {
      const user = endpoint.access === 'user' ? await authenticate(request) : undefined;
      await readBody(request, response, endpoint.bodyLimit);
      const input = {
        user,
        request,
        params: read(endpoint.params, request.params),
        query: read(endpoint.query, request.query),
        body: read(endpoint.body, request.body),
      } as HandlerInput<A, P, Q, B>;
      const reply = endpoint.response.parse(await handle(input));
      // Public data may be kept, if the client asks first whether it is still current (ETag).
      const isPublicRead = endpoint.method === 'get' && endpoint.access === 'public';
      response.set('Cache-Control', isPublicRead ? 'no-cache' : 'no-store');
      response.status(endpoint.status).json(reply);
    });
  };
}

export type Mount = ReturnType<typeof createMount>;
