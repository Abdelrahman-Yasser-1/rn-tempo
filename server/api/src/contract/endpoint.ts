// The portal's website imports the contract too, so nothing here may import code of the server.
import type { z } from 'zod';

import type { Permission } from './admin/roles.ts';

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
  /** `7mb`. Without it, a body may have 100 kB. */
  bodyLimit?: string;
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
