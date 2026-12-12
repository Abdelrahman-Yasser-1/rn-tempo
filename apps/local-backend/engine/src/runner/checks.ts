import { z } from 'zod';

import type { RunnerCheck, RunnerCheckResult, RunnerChecksInput, RunnerChecksOutcome, RunnerExtract, RunnerHeader } from '../shared/admin-api.ts';
import { RunnerSendError } from './send.ts';

/** Most checks and extracts one request holds. */
export const MAX_CHECKS = 50;
export const MAX_EXTRACTS = 20;
/** `actual` in a result is cut here, so a report stays readable. */
const SHOWN = 200;
/** A JSON body over this size is not read for checks (the runner keeps at most 16 MB). */
const MAX_JSON_BODY = 16 * 1024 * 1024;

const SOURCES = ['status', 'header', 'json', 'body', 'time'] as const;
const OPS = ['equals', 'notEquals', 'contains', 'notContains', 'exists', 'notExists', 'lessThan', 'greaterThan'] as const;
const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,100}$/;

const CheckSchema = z
  .strictObject({ source: z.enum(SOURCES), path: z.string().min(1).max(500).optional(), op: z.enum(OPS), value: z.string().max(10_000).optional() })
  .superRefine((check, ctx) => {
    const needsPath = check.source === 'header' || check.source === 'json';
    if (needsPath && check.path === undefined) ctx.addIssue({ code: 'custom', message: `A ${check.source} check needs a "path" (${check.source === 'header' ? 'the header name' : 'a JSON path like data.token'}).` });
    if (!needsPath && check.path !== undefined) ctx.addIssue({ code: 'custom', message: `A ${check.source} check has no "path".` });
    if (check.source === 'json' && check.path !== undefined) {
      try {
        jsonPath(check.path);
      } catch (error) {
        ctx.addIssue({ code: 'custom', message: (error as Error).message });
      }
    }
    const bare = check.op === 'exists' || check.op === 'notExists';
    if (bare && check.value !== undefined) ctx.addIssue({ code: 'custom', message: `"${check.op}" takes no "value".` });
    if (!bare && check.value === undefined) ctx.addIssue({ code: 'custom', message: `"${check.op}" needs a "value".` });
    if ((check.op === 'lessThan' || check.op === 'greaterThan') && check.value !== undefined && !Number.isFinite(Number(check.value.trim() === '' ? NaN : check.value))) ctx.addIssue({ code: 'custom', message: `"${check.op}" compares numbers, so "value" is a number.` });
  });

const ExtractSchema = z
  .strictObject({ variable: z.string().regex(VARIABLE_NAME, 'A variable name is 1 to 100 letters, digits, _ . or -.'), source: z.enum(['header', 'json']), path: z.string().min(1).max(500) })
  .superRefine((extract, ctx) => {
    if (extract.source !== 'json') return;
    try {
      jsonPath(extract.path);
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: (error as Error).message });
    }
  });

/** The schemas of a saved request's `checks` and `extract`, for the request files. */
export const ChecksSchema = z.array(CheckSchema).max(MAX_CHECKS);
export const ExtractsSchema = z.array(ExtractSchema).max(MAX_EXTRACTS);

const problems = (error: z.ZodError, label: string): string => error.issues.map((issue) => `${[label, ...issue.path].join('.')}: ${issue.message}`).join('; ');

/** Reads a saved request's `checks`, or throws the reasons. */
export function parseChecks(value: unknown): RunnerCheck[] {
  if (value === undefined) return [];
  const parsed = ChecksSchema.safeParse(value);
  if (!parsed.success) throw new RunnerSendError(problems(parsed.error, 'checks'));
  return parsed.data as RunnerCheck[];
}

/** Reads a saved request's `extract`, or throws the reasons. Two extracts may not set the same variable. */
export function parseExtracts(value: unknown): RunnerExtract[] {
  if (value === undefined) return [];
  const parsed = ExtractsSchema.safeParse(value);
  if (!parsed.success) throw new RunnerSendError(problems(parsed.error, 'extract'));
  const names = new Set<string>();
  for (const extract of parsed.data) {
    if (names.has(extract.variable)) throw new RunnerSendError(`extract: "${extract.variable}" is set twice.`);
    names.add(extract.variable);
  }
  return parsed.data as RunnerExtract[];
}

const ResponseSchema = z.strictObject({
  status: z.number().int().min(100).max(999),
  headers: z.array(z.strictObject({ name: z.string().max(200), value: z.string().max(64 * 1024) })).max(500),
  encoding: z.enum(['utf8', 'base64']),
  body: z.string(),
  timing: z.looseObject({ totalMs: z.number().nonnegative() }).optional(),
});

/** Reads `POST /runner/checks`' body, or throws a reason. Other fields of a runner response (`url`, `size`…) are ignored. */
export function parseChecksInput(value: unknown): Required<Omit<RunnerChecksInput, 'response'>> & { response: CheckedResponse } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new RunnerSendError('Send { "response": { … }, "checks"?: [ … ], "extract"?: [ … ] }.');
  const raw = value as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (key !== 'response' && key !== 'checks' && key !== 'extract') throw new RunnerSendError(`"${key}" is not part of a checks request.`);
  if (typeof raw.response !== 'object' || raw.response === null) throw new RunnerSendError('"response" is the response the runner got.');
  const { status, headers, encoding, body, timing } = raw.response as Record<string, unknown>;
  const parsed = ResponseSchema.safeParse({ status, headers, encoding, body, ...(timing === undefined ? {} : { timing }) });
  if (!parsed.success) throw new RunnerSendError(problems(parsed.error, 'response'));
  if (parsed.data.body.length > MAX_JSON_BODY * 2) throw new RunnerSendError('"response.body" is too large.');
  return { response: parsed.data, checks: parseChecks(raw.checks), extract: parseExtracts(raw.extract) };
}

/** The part of a response that checks read. */
export interface CheckedResponse {
  status: number;
  headers: RunnerHeader[];
  encoding: 'utf8' | 'base64';
  body: string;
  timing?: { totalMs: number };
}

type Segment = { key: string } | { index: number };

/** Splits a JSON path (`data.items[0].id`, `$.user["first name"]`) into its keys and indexes, or throws why it cannot. */
export function jsonPath(path: string): Segment[] {
  let rest = path.trim();
  if (rest.startsWith('$')) rest = rest.slice(1);
  if (rest.startsWith('.')) rest = rest.slice(1);
  const segments: Segment[] = [];
  let i = 0;
  const bad = (why: string): Error => new Error(`"${path}" is not a JSON path we can read: ${why}. Write it like data.items[0].id.`);
  while (i < rest.length) {
    const char = rest[i];
    if (char === '[') {
      const close = rest.indexOf(']', i);
      if (close === -1) throw bad('a [ is not closed');
      const inner = rest.slice(i + 1, close).trim();
      if (/^\d+$/.test(inner)) segments.push({ index: Number(inner) });
      else if (/^"(?:[^"\\]|\\.)*"$/.test(inner) || /^'[^']*'$/.test(inner)) segments.push({ key: inner.startsWith('"') ? (JSON.parse(inner) as string) : inner.slice(1, -1) });
      else throw bad(`[${inner}] is neither a number nor a quoted name`);
      i = close + 1;
      if (rest[i] === '.') {
        i += 1;
        if (i >= rest.length) throw bad('it ends with a dot');
      }
      continue;
    }
    let end = i;
    while (end < rest.length && rest[end] !== '.' && rest[end] !== '[') end += 1;
    const key = rest.slice(i, end);
    if (key === '') throw bad('a name is empty');
    segments.push({ key });
    i = end;
    if (rest[i] === '.') {
      i += 1;
      if (i >= rest.length) throw bad('it ends with a dot');
    }
  }
  return segments;
}

/** The value at a JSON path, or `found: false`. `length` on a list or text counts it. */
function valueAt(root: unknown, segments: Segment[]): { found: true; value: unknown } | { found: false } {
  let current: unknown = root;
  for (const segment of segments) {
    if ('index' in segment) {
      if (!Array.isArray(current) || segment.index >= current.length) return { found: false };
      current = current[segment.index];
      continue;
    }
    if (segment.key === 'length' && (Array.isArray(current) || typeof current === 'string')) {
      current = current.length;
      continue;
    }
    if (typeof current !== 'object' || current === null || Array.isArray(current) || !Object.hasOwn(current, segment.key)) return { found: false };
    current = (current as Record<string, unknown>)[segment.key];
  }
  return { found: true, value: current };
}

const asText = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));

/** Reads the response once for all its checks and extracts. */
class Reader {
  private readonly response: CheckedResponse;
  private json: { ok: true; value: unknown } | { ok: false; why: string } | undefined;

  constructor(response: CheckedResponse) {
    this.response = response;
  }

  private parsed(): { ok: true; value: unknown } | { ok: false; why: string } {
    if (this.json !== undefined) return this.json;
    if (this.response.encoding !== 'utf8') this.json = { ok: false, why: 'The body is not text.' };
    else if (this.response.body.length > MAX_JSON_BODY) this.json = { ok: false, why: 'The body is too large to read as JSON.' };
    else {
      try {
        this.json = { ok: true, value: JSON.parse(this.response.body) as unknown };
      } catch {
        this.json = { ok: false, why: 'The body is not JSON.' };
      }
    }
    return this.json;
  }

  /** The text a source holds, or `undefined` with why there is none. */
  read(source: RunnerCheck['source'], path: string | undefined): { value?: string; why?: string } {
    switch (source) {
      case 'status':
        return { value: String(this.response.status) };
      case 'time':
        return this.response.timing === undefined ? { why: 'The response has no timing.' } : { value: String(Math.round(this.response.timing.totalMs)) };
      case 'body':
        return this.response.encoding === 'utf8' ? { value: this.response.body } : { why: 'The body is not text.' };
      case 'header': {
        const lower = (path ?? '').toLowerCase();
        const values = this.response.headers.filter((header) => header.name.toLowerCase() === lower).map((header) => header.value);
        return values.length === 0 ? {} : { value: values.join(', ') };
      }
      case 'json': {
        const json = this.parsed();
        if (!json.ok) return { why: json.why };
        const found = valueAt(json.value, jsonPath(path ?? ''));
        return found.found ? { value: asText(found.value) } : {};
      }
    }
  }
}

const label = (check: RunnerCheck): string => (check.source === 'header' ? `the header ${String(check.path)}` : check.source === 'json' ? String(check.path) : check.source === 'time' ? 'the time (ms)' : `the ${check.source}`);
const noun = (check: RunnerCheck): string => (check.source === 'header' ? `header ${String(check.path)}` : check.source === 'json' ? `value at ${String(check.path)}` : check.source);
const shown = (text: string): string => (text.length > SHOWN ? `${text.slice(0, SHOWN)}…` : text);

function evaluate(check: RunnerCheck, reader: Reader): RunnerCheckResult {
  const { value: actual, why } = reader.read(check.source, check.path);
  const result = (passed: boolean, message: string): RunnerCheckResult => ({ check, passed, ...(actual === undefined ? {} : { actual: shown(actual) }), ...(passed ? {} : { message }) });
  const expected = check.value ?? '';
  const got = actual === undefined ? (why ?? `There is no ${noun(check)}.`) : `It is "${shown(actual)}".`;
  switch (check.op) {
    case 'exists':
      return result(actual !== undefined, `Expected ${label(check)} to exist. ${got}`);
    case 'notExists':
      return result(actual === undefined, `Expected no ${label(check)}. ${got}`);
    case 'equals':
      return result(actual === expected, `Expected ${label(check)} to equal "${shown(expected)}". ${got}`);
    case 'notEquals':
      return result(actual !== undefined && actual !== expected, `Expected ${label(check)} not to equal "${shown(expected)}". ${got}`);
    case 'contains':
      return result(actual?.includes(expected) === true, `Expected ${label(check)} to contain "${shown(expected)}". ${got}`);
    case 'notContains':
      return result(actual !== undefined && !actual.includes(expected), `Expected ${label(check)} not to contain "${shown(expected)}". ${got}`);
    case 'lessThan':
    case 'greaterThan': {
      const number = actual === undefined || actual.trim() === '' ? NaN : Number(actual);
      const limit = Number(expected);
      const passed = Number.isFinite(number) && (check.op === 'lessThan' ? number < limit : number > limit);
      return result(passed, `Expected ${label(check)} to be ${check.op === 'lessThan' ? 'less' : 'more'} than ${expected}. ${actual !== undefined && !Number.isFinite(number) ? `"${shown(actual)}" is not a number.` : got}`);
    }
  }
}

/** Runs the checks and extracts on a response. A request passes when every check passes and every extract found a value. */
export function runChecks(response: CheckedResponse, checks: readonly RunnerCheck[], extracts: readonly RunnerExtract[]): RunnerChecksOutcome {
  const reader = new Reader(response);
  const results = checks.map((check) => evaluate(check, reader));
  const variables: Record<string, string> = {};
  const missing: string[] = [];
  for (const extract of extracts) {
    const { value } = reader.read(extract.source, extract.path);
    if (value === undefined) missing.push(extract.variable);
    else variables[extract.variable] = value;
  }
  return { passed: results.every((result) => result.passed) && missing.length === 0, results, variables, missing };
}

/** Why an extract found nothing, for a run's report. */
export function missingMessage(extracts: readonly RunnerExtract[], missing: readonly string[]): string {
  return missing
    .map((name) => {
      const extract = extracts.find((entry) => entry.variable === name);
      return `Could not set {{${name}}}: no ${extract?.source === 'header' ? `header ${extract.path}` : `value at ${extract?.path ?? '?'}`}.`;
    })
    .join(' ');
}
