import type {
  RunnerCheck,
  RunnerCheckOp,
  RunnerCheckSource,
  RunnerChecksInput,
  RunnerChecksOutcome,
  RunnerExtract,
  RunnerResponse,
} from '../api/admin-api.gen';

/** The checks run on a response: their outcome, or why they could not run. */
export type TestsOutcome = { outcome?: RunnerChecksOutcome; error?: string };

/** What a check reads, as the form names it (T17.E5). */
export const CHECK_SOURCES: readonly { id: RunnerCheckSource; label: string }[] = [
  { id: 'status', label: 'Status' },
  { id: 'header', label: 'Header' },
  { id: 'json', label: 'JSON value' },
  { id: 'body', label: 'Body text' },
  { id: 'time', label: 'Time (ms)' },
];

export const CHECK_OPS: readonly { id: RunnerCheckOp; label: string }[] = [
  { id: 'equals', label: 'equals' },
  { id: 'notEquals', label: 'is not' },
  { id: 'contains', label: 'contains' },
  { id: 'notContains', label: 'does not contain' },
  { id: 'exists', label: 'exists' },
  { id: 'notExists', label: 'does not exist' },
  { id: 'lessThan', label: 'is less than' },
  { id: 'greaterThan', label: 'is more than' },
];

export const needsPath = (source: RunnerCheckSource): boolean =>
  source === 'header' || source === 'json';
export const needsValue = (op: RunnerCheckOp): boolean => op !== 'exists' && op !== 'notExists';

export const newCheck = (): RunnerCheck => ({ source: 'status', op: 'equals', value: '200' });
export const newExtract = (): RunnerExtract => ({ variable: '', source: 'json', path: '' });

const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,100}$/;

const sourceLabel = (source: RunnerCheckSource): string =>
  CHECK_SOURCES.find((item) => item.id === source)?.label ?? source;
const opLabel = (op: RunnerCheckOp): string =>
  CHECK_OPS.find((item) => item.id === op)?.label ?? op;

/** A check in words: `status equals 200`, `JSON value order.status equals "paid"`. */
export function describeCheck(check: RunnerCheck): string {
  const what = needsPath(check.source)
    ? `${sourceLabel(check.source)} ${check.path ?? ''}`
    : sourceLabel(check.source);
  return `${what} ${opLabel(check.op)}${needsValue(check.op) ? ` ${check.value ?? ''}` : ''}`
    .replace(/\s+/g, ' ')
    .trim();
}

/** Why the engine would refuse a check, or null. */
export function checkProblem(check: RunnerCheck): string | null {
  if (needsPath(check.source) && (check.path ?? '').trim() === '')
    return check.source === 'header' ? 'Name the header.' : 'Give a JSON path, like data.token.';
  if (needsValue(check.op) && (check.value ?? '') === '') return 'Give a value to compare with.';
  if (
    (check.op === 'lessThan' || check.op === 'greaterThan') &&
    !Number.isFinite(Number(check.value))
  )
    return 'This compares numbers, so give a number.';
  return null;
}

export function extractProblem(
  extract: RunnerExtract,
  others: readonly RunnerExtract[],
): string | null {
  if (!VARIABLE_NAME.test(extract.variable)) return 'Name the variable: letters, digits, _ . or -.';
  if (extract.path.trim() === '')
    return extract.source === 'header' ? 'Name the header.' : 'Give a JSON path.';
  if (others.some((other) => other !== extract && other.variable === extract.variable))
    return `${extract.variable} is set twice.`;
  return null;
}

/** A check in the shape the engine takes: a path only where one is read, a value only where one is compared. */
export function cleanCheck(check: RunnerCheck): RunnerCheck {
  return {
    source: check.source,
    ...(needsPath(check.source) ? { path: (check.path ?? '').trim() } : {}),
    op: check.op,
    ...(needsValue(check.op) ? { value: check.value ?? '' } : {}),
  };
}

/** The checks and extracts that can be run or saved, and how many were left out as unfinished. */
export function readyChecks(
  checks: readonly RunnerCheck[] | undefined,
  extract: readonly RunnerExtract[] | undefined,
): { checks: RunnerCheck[]; extract: RunnerExtract[]; unfinished: number } {
  const goodChecks = (checks ?? []).filter((check) => checkProblem(check) === null).map(cleanCheck);
  const allExtracts = extract ?? [];
  const goodExtracts = allExtracts
    .filter((item) => extractProblem(item, allExtracts) === null)
    .map((item) => ({ ...item, path: item.path.trim() }));
  return {
    checks: goodChecks,
    extract: goodExtracts,
    unfinished:
      (checks ?? []).length - goodChecks.length + allExtracts.length - goodExtracts.length,
  };
}

/** What `POST /runner/checks` takes for this response. */
export function checksInput(
  response: RunnerResponse,
  checks: readonly RunnerCheck[],
  extract: readonly RunnerExtract[],
): RunnerChecksInput {
  return {
    response: {
      status: response.status,
      headers: response.headers,
      encoding: response.encoding,
      body: response.body,
      timing: { totalMs: response.timing.totalMs },
    },
    checks: [...checks],
    extract: [...extract],
  };
}
