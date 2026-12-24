import type { Request, RequestHandler, Response, Router } from 'express';
import type { z } from 'zod';

import { ROLE_PERMISSIONS, type Permission, type Role } from '../contract/admin/roles.ts';
import type { Endpoint, Input, Schema } from '../contract/endpoint.ts';
import { writeAudit, type Audit } from '../features/audit/audit.ts';
import { readBody } from './body.ts';
import type { Clock } from './clock.ts';
import type { Database, Tables } from './database.ts';
import { read as readInput } from './mount.ts';
import { Problem } from './problem.ts';

export type SignedInAdmin = Readonly<{
  id: number;
  name: string;
  email: string;
  role: Role;
  sessionId: number;
}>;

type NeedsPermission = Readonly<{ permission: Permission }>;
type Inputs<P, Q, B> = Readonly<{ params: Input<P>; query: Input<Q>; body: Input<B> }>;
type AdminInputs<P, Q, B> = Inputs<P, Q, B> & Readonly<{ admin: SignedInAdmin }>;

type Written<R extends Schema> = Readonly<{
  reply: z.input<R>;
  audit: Audit;
  /** Runs when the change is saved, before the reply. For mail: it cannot be taken back. */
  afterwards?: () => Promise<void>;
}>;

type Deps = Readonly<{
  db: Database;
  clock: Clock;
  authenticate: (request: Request) => Promise<SignedInAdmin>;
}>;

/**
 * Connects the endpoints of the portal. The order never changes: who is it, may they do this, is the
 * input valid. So a person without the permission learns nothing about the input.
 */
export function createAdminMount(router: Router, { db, clock, authenticate }: Deps) {
  function connect(
    endpoint: Endpoint,
    before: readonly RequestHandler[],
    answer: (request: Request, response: Response) => Promise<unknown>,
  ): void {
    const note: RequestHandler = (request, response, next) => {
      response.locals['route'] = request.baseUrl + endpoint.path;
      next();
    };
    router[endpoint.method](endpoint.path, note, ...before, async (request, response) => {
      const reply = endpoint.response.parse(await answer(request, response));
      response.set('Cache-Control', 'no-store').status(endpoint.status).json(reply);
    });
  }

  /** Call it after the permission is known: it reads the body. */
  async function inputs<P, Q, B>(endpoint: Endpoint, request: Request, response: Response) {
    await readBody(request, response, endpoint.bodyLimit);
    return {
      params: readInput(endpoint.params, request.params),
      query: readInput(endpoint.query, request.query),
      body: readInput(endpoint.body, request.body),
    } as Inputs<P, Q, B>;
  }

  async function allowed(request: Request, permission: Permission): Promise<SignedInAdmin> {
    const admin = await authenticate(request);
    if (!ROLE_PERMISSIONS[admin.role].includes(permission)) {
      throw new Problem(403, 'Your role does not allow this');
    }
    return admin;
  }

  /** Signing in and accepting an invite. Nobody is signed in yet. */
  function open<
    P extends Schema | undefined,
    Q extends Schema | undefined,
    B extends Schema | undefined,
    R extends Schema,
  >(
    endpoint: Endpoint<'portal', P, Q, B, R>,
    handle: (input: Inputs<P, Q, B>, response: Response) => Promise<z.input<R>>,
    ...before: readonly RequestHandler[]
  ): void {
    connect(endpoint, before, async (request, response) =>
      handle(await inputs<P, Q, B>(endpoint, request, response), response),
    );
  }

  /** The own session: every role may look at it and end it. */
  function own<R extends Schema>(
    endpoint: Endpoint<'admin', undefined, undefined, undefined, R>,
    handle: (admin: SignedInAdmin, response: Response) => Promise<z.input<R>>,
  ): void {
    connect(endpoint, [], async (request, response) =>
      handle(await authenticate(request), response),
    );
  }

  /** Only looks. An endpoint that changes something is refused when the API starts. */
  function read<
    P extends Schema | undefined,
    Q extends Schema | undefined,
    B extends Schema | undefined,
    R extends Schema,
  >(
    endpoint: Endpoint<NeedsPermission, P, Q, B, R>,
    handle: (input: AdminInputs<P, Q, B>) => Promise<z.input<R>>,
  ): void {
    if (endpoint.method !== 'get') {
      throw new Error(`${endpoint.id} changes something, so it needs \`write\` and an audit entry`);
    }
    connect(endpoint, [], async (request, response) => {
      const admin = await allowed(request, endpoint.access.permission);
      return handle({ admin, ...(await inputs<P, Q, B>(endpoint, request, response)) });
    });
  }

  /**
   * Changes something. `handle` gets the tables of a transaction and must say what it did, so a
   * change without its entry in the audit log does not compile.
   */
  function write<
    P extends Schema | undefined,
    Q extends Schema | undefined,
    B extends Schema | undefined,
    R extends Schema,
  >(
    endpoint: Endpoint<NeedsPermission, P, Q, B, R>,
    handle: (input: AdminInputs<P, Q, B>, tables: Tables) => Promise<Written<R>>,
  ): void {
    connect(endpoint, [], async (request, response) => {
      const admin = await allowed(request, endpoint.access.permission);
      const input = { admin, ...(await inputs<P, Q, B>(endpoint, request, response)) };
      const written = await db.transaction(async (tx) => {
        const result = await handle(input, tx.orm.public);
        await writeAudit(tx.orm.public, clock(), admin, result.audit);
        return result;
      });
      await written.afterwards?.();
      return written.reply;
    });
  }

  return { open, own, read, write };
}

export type AdminMount = ReturnType<typeof createAdminMount>;
