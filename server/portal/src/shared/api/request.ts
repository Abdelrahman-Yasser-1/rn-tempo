import type { Endpoint, Schema } from 'api/contract/endpoint.ts';
import { z } from 'zod';

// Zod compiles its checks with `new Function` if it may. Our Content-Security-Policy forbids that.
z.config({ jitless: true });

const ProblemSchema = z.object({
  errors: z.array(z.object({ path: z.string() })).default([]),
});

/** Every answer that is not the expected one. `status` 0 means that there was no answer. */
export class ApiError extends Error {
  readonly status: number;
  /** The fields the API refused, such as `latestVersion.ios`. */
  readonly fields: readonly string[];

  constructor(status: number, fields: readonly string[] = []) {
    super(`The API answered ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

type Part<Name extends string, S> = S extends Schema ? Record<Name, z.input<S>> : object;
export type RequestInput<P, Q, B> = Part<'params', P> & Part<'query', Q> & Part<'body', B>;

/** Sends one request of the contract. What it needs and what it returns come from the endpoint. */
export async function request<
  P extends Schema | undefined,
  Q extends Schema | undefined,
  B extends Schema | undefined,
  R extends Schema,
>(
  endpoint: Endpoint<Endpoint['access'], P, Q, B, R>,
  input: RequestInput<P, Q, B>,
  signal?: AbortSignal,
): Promise<z.output<R>> {
  const { params, query, body } = input as Partial<
    Record<'params' | 'query', Record<string, string | number>> & { body: unknown }
  >;
  const path = endpoint.path.replace(/:(\w+)/g, (_match, name: string) =>
    encodeURIComponent(String(params?.[name])),
  );
  const search = new URLSearchParams(
    Object.entries(query ?? {}).map(([key, value]) => [key, String(value)]),
  ).toString();
  const response = await fetch(`/api/v1${path}${search && `?${search}`}`, {
    method: endpoint.method.toUpperCase(),
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
    ...(signal ? { signal } : {}),
  }).catch((error: unknown) => {
    if (signal?.aborted) {
      throw error;
    }
    throw new ApiError(0);
  });
  const answer: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const problem = ProblemSchema.safeParse(answer);
    throw new ApiError(
      response.status,
      problem.data?.errors.map(({ path: field }) => field),
    );
  }
  return endpoint.response.parse(answer);
}
