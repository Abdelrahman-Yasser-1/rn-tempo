import { z } from 'zod';

import type { CodeTarget, RunnerRequest } from '../shared/admin-api.ts';

export type { CodeTarget, CurlParse, GeneratedCode, RunnerBody, RunnerFormField, RunnerHeader, RunnerRedirect, RunnerRequest, RunnerResponse, RunnerSend, RunnerSendSettings, RunnerTiming, SavedRequest, SavedRequestInput, RunnerRequestSummary, RunnerFolder, RunnerTree, RunnerMove, RunnerVariable, RunnerEnvironment, RunnerEnvironmentInput, RunnerHistoryEntry, RunnerRun, RunnerRunResult, RunnerRunReport, RunnerSaveScenario, RunnerScenario, RunnerSavedScenario, RunnerGraphqlBody, RunnerGraphqlSchema, RunnerLiveKind, RunnerLiveOpen, RunnerLiveSession, RunnerLiveMessage, RunnerLiveRead, RunnerCheck, RunnerCheckOp, RunnerCheckSource, RunnerExtract, RunnerCheckResult, RunnerChecksInput, RunnerChecksOutcome } from '../shared/admin-api.ts';

/** Longest request text a runner route takes (URL, headers and body together are far below this in practice). */
export const MAX_RUNNER_TEXT = 1024 * 1024;
const MAX_HEADERS = 200;
const MAX_FIELDS = 200;

export const CODE_TARGETS = ['curl', 'fetch', 'axios', 'python', 'swift', 'kotlin', 'dart'] as const satisfies readonly CodeTarget[];

const HeaderName = z.string().min(1).max(200).regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/, 'A header name is letters, digits and - (no spaces or colons).');
const HeaderValue = z
  .string()
  .max(16 * 1024)
  .refine((value) => !/[\r\n]/.test(value), 'A header value is one line.');

const FormField = z.union([z.strictObject({ name: z.string().min(1).max(200), value: z.string().max(MAX_RUNNER_TEXT) }), z.strictObject({ name: z.string().min(1).max(200), file: z.string().min(1).max(4096) })]);

/** The schema of a runner request, as the runner routes take it. */
export const RunnerRequestSchema = z.strictObject({
  method: z.string().regex(/^[A-Za-z]{1,16}$/, 'Use an HTTP method such as GET or POST.'),
  url: z.string().min(1).max(64 * 1024),
  headers: z.array(z.strictObject({ name: HeaderName, value: HeaderValue })).max(MAX_HEADERS),
  body: z
    .discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('json'), text: z.string().max(MAX_RUNNER_TEXT) }),
      z.strictObject({ kind: z.literal('text'), text: z.string().max(MAX_RUNNER_TEXT) }),
      z.strictObject({ kind: z.literal('form'), fields: z.array(FormField).max(MAX_FIELDS) }),
      z.strictObject({ kind: z.literal('file'), file: z.string().max(4096) }),
      z.strictObject({
        kind: z.literal('graphql'),
        query: z.string().min(1, 'A GraphQL request has a query.').max(MAX_RUNNER_TEXT),
        variables: z.string().max(MAX_RUNNER_TEXT).optional(),
        operationName: z.string().max(200).regex(/^([_A-Za-z][_0-9A-Za-z]*)?$/, 'An operation name is letters, digits and _, not starting with a digit.').optional(),
      }),
    ])
    .optional(),
});

/** Parses a runner request, or returns one line per problem (`headers.0.name: …`). */
export function parseRunnerRequest(value: unknown): { ok: true; request: RunnerRequest } | { ok: false; problems: string[] } {
  const parsed = RunnerRequestSchema.safeParse(value);
  if (parsed.success) return { ok: true, request: { ...parsed.data, method: parsed.data.method.toUpperCase() } as RunnerRequest };
  return { ok: false, problems: parsed.error.issues.map((issue) => `${issue.path.length === 0 ? 'request' : issue.path.join('.')}: ${issue.message}`) };
}

/** The value of the first header with this name (any case). */
export function headerOf(request: RunnerRequest, name: string): string | undefined {
  const lower = name.toLowerCase();
  return request.headers.find((header) => header.name.toLowerCase() === lower)?.value;
}
