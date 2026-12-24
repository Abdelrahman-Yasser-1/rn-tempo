import type { Request, RequestHandler, Router } from 'express';
import type { z } from 'zod';

import type { Permission } from '../contract/admin/roles.ts';
import { Problem } from './problem.ts';

/** The person who sent the request, and the session their token belongs to. */
export type SessionUser = { id: number; sessionId: string };

/** Endpoints of the app. `user` needs an access token. */
export type AppAccess = 'public' | 'user';
/**
 * Endpoints of the portal, which use a cookie. `portal` needs nobody signed in, `admin` anybody, and
 * the rest a role with that permission.
 */
export type AdminAccess = 'portal' | 'admin' | Readonly<{ permission: Permission }>;
export type Access = AppAccess | AdminAccess;

export type Schema = z.ZodType;
export type Input<S> = S extends Schema ? z.output<S> : undefined;

/**
 * One endpoint: everything a client may know about it. Validation, the OpenAPI file and the contract
 * test all read this object, so they cannot disagree.
 */
export type Endpoint<
  A extends Access = Access,
  P extends Schema | undefined = Schema | undefined,
  Q extends Schema | undefined = Schema | undefined,
  B extends Schema | undefined = Schema | undefined,
  R extends Schema = Schema,
> = Readonly<{
  id: string;
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** Express style, below the version: `/products/:id`. */
  path: string;
  summary: string;
  tag: string;
  access: A;
  params?: P;
  query?: Q;
  body?: B;
  /** The status of a successful reply. */
  status: 200 | 201;
  response: R;
  /** Problems a client should expect, besides 400 (wrong input), 401 (access `user`) and 500. */
  problems?: Readonly<Record<number, string>>;
}>;

export function defineEndpoint<
  A extends Access,
  R extends Schema,
  P extends Schema | undefined = undefined,
  Q extends Schema | undefined = undefined,
  B extends Schema | undefined = undefined,
>(endpoint: Endpoint<A, P, Q, B, R>): Endpoint<A, P, Q, B, R> {
  return endpoint;
}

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
