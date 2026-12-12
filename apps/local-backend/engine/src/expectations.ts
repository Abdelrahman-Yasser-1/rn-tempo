import { z } from 'zod';

import type { RequestExpectation } from './shared/expectations.ts';

/** Most expectations one check takes (admin API and the CLI's `expect` command). */
export const MAX_EXPECTATIONS = 100;
const MAX_COUNT = 100_000;

const Count = z.number().int().min(0).max(MAX_COUNT);

/** The schema of one expectation, as the admin API and the CLI's file take it. */
export const RequestExpectationSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(100).optional(),
    method: z
      .string()
      .regex(/^[A-Za-z]{1,10}$/, 'Use an HTTP method such as GET or POST, or WS.')
      .optional(),
    path: z.string().min(1).max(2000).startsWith('/', 'A path starts with /.'),
    query: z.record(z.string().min(1).max(200), z.string().max(2000)).optional(),
    body: z.unknown().optional(),
    count: z
      .union([Count, z.strictObject({ min: Count.optional(), max: Count.optional() })])
      .optional()
      .refine((count) => typeof count !== 'object' || count.min !== undefined || count.max !== undefined, 'Give count.min, count.max or both.')
      .refine((count) => typeof count !== 'object' || count.min === undefined || count.max === undefined || count.min <= count.max, 'count.min is more than count.max.'),
    since: z.iso.datetime({ offset: true }).optional(),
    until: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((value) => value.since === undefined || value.until === undefined || Date.parse(value.since) < Date.parse(value.until), 'since is not before until.');

export const RequestExpectationListSchema = z.array(RequestExpectationSchema).min(1).max(MAX_EXPECTATIONS);

/** Parses a list of expectations, or returns one line per problem (`1.path: A path starts with /.`). */
export function parseExpectations(value: unknown): { ok: true; expectations: RequestExpectation[] } | { ok: false; problems: string[] } {
  const parsed = RequestExpectationListSchema.safeParse(value);
  if (parsed.success) return { ok: true, expectations: parsed.data as RequestExpectation[] };
  return { ok: false, problems: parsed.error.issues.map((issue) => `${issue.path.length === 0 ? 'expectations' : issue.path.join('.')}: ${issue.message}`) };
}
