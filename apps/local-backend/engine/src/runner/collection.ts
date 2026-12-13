import { performance } from 'node:perf_hooks';

import type { RunnerFolder, RunnerRequest, RunnerResponse, RunnerRun, RunnerRunReport, RunnerRunResult, RunnerSendSettings } from '../shared/admin-api.ts';
import { missingMessage, runChecks } from './checks.ts';
import { liveKindOf } from './codegen-live.ts';
import { collator, RunnerFileNotFound, splitPath, type RunnerFiles } from './files.ts';
import { prepareSend, RunnerNetworkError, RunnerSendError, withEnvironment, withFolders } from './send.ts';

/** Sends one prepared request: over the network on a local engine, in process on a team server. */
export type RunnerSender = (request: RunnerRequest, settings: RunnerSendSettings) => Promise<RunnerResponse>;

/** A request passes when it gets an answer with a status below this. */
export const FAILING_STATUS = 400;

/** Reads `POST /runner/run`'s body, or throws a reason. */
export function parseRun(value: unknown): RunnerRun {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new RunnerSendError('Send { "collection": "Collection/Folder", "environment"?: "…", "variables"?: { … } }.');
  const raw = value as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (key !== 'collection' && key !== 'environment' && key !== 'variables' && key !== 'only') throw new RunnerSendError(`"${key}" is not part of a run.`);
  if (typeof raw.collection !== 'string') throw new RunnerSendError('"collection" is the path of a collection or folder, like "Shop" or "Shop/Orders".');
  const run: RunnerRun = { collection: splitPath(raw.collection, 'folder').join('/') };
  if (raw.environment !== undefined) {
    if (typeof raw.environment !== 'string' || raw.environment === '') throw new RunnerSendError('"environment" is the name of an environment.');
    run.environment = raw.environment;
  }
  if (raw.variables !== undefined) {
    if (typeof raw.variables !== 'object' || raw.variables === null || Array.isArray(raw.variables)) throw new RunnerSendError('"variables" is an object of names to text values.');
    const variables: Record<string, string> = {};
    for (const [name, text] of Object.entries(raw.variables)) {
      if (typeof text !== 'string') throw new RunnerSendError(`The variable "${name}" is not text.`);
      variables[name] = text;
    }
    run.variables = variables;
  }
  if (raw.only !== undefined) {
    if (!Array.isArray(raw.only) || raw.only.length === 0 || raw.only.some((path) => typeof path !== 'string')) throw new RunnerSendError('"only" is a list of the paths of requests to run.');
    run.only = raw.only as string[];
  }
  return run;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const optional = (value: unknown, type: 'string' | 'number'): boolean => value === undefined || typeof value === type;

/** A report sent back to be written as JUnit (`POST /runner/junit`), checked for the fields the XML uses. */
export function parseReport(value: unknown): RunnerRunReport {
  const fail = (): never => {
    throw new RunnerSendError('Send { "report": … } with a report as POST /runner/run answers it.');
  };
  if (!isRecord(value) || !isRecord(value.report)) return fail();
  const report = value.report;
  if (typeof report.collection !== 'string' || !optional(report.environment, 'string') || typeof report.startedAt !== 'string') return fail();
  if (typeof report.totalMs !== 'number' || typeof report.total !== 'number' || typeof report.passed !== 'number' || typeof report.failed !== 'number' || !optional(report.skipped, 'number')) return fail();
  if (!Array.isArray(report.results)) return fail();
  for (const result of report.results as unknown[]) {
    if (!isRecord(result) || typeof result.path !== 'string' || typeof result.name !== 'string' || typeof result.passed !== 'boolean') return fail();
    if (result.skipped !== undefined && typeof result.skipped !== 'boolean') return fail();
    if (!optional(result.method, 'string') || !optional(result.error, 'string') || !optional(result.status, 'number') || !optional(result.totalMs, 'number')) return fail();
    if (result.checks !== undefined && (!Array.isArray(result.checks) || (result.checks as unknown[]).some((check) => !isRecord(check) || typeof check.passed !== 'boolean'))) return fail();
  }
  return report as unknown as RunnerRunReport;
}

type Step = { kind: 'request'; path: string; name: string } | { kind: 'problem'; path: string; name: string; message: string };

/**
 * The requests of a folder in the order they run: its requests and sub-folders together, by name with numbers in order
 * (`1 Login`, `2 Orders/…`, `10 Log out`), each sub-folder run in full where it falls. Files that could not be read stay
 * in their place and fail.
 */
function steps(folder: RunnerFolder, problems: { path: string; message: string }[]): Step[] {
  type Entry = { name: string; run: () => Step[] };
  const parentOf = (path: string): string => path.split('/').slice(0, -1).join('/');
  const entries: Entry[] = [
    ...folder.requests.map((request): Entry => ({ name: request.name, run: () => [{ kind: 'request', path: request.path, name: request.name }] })),
    ...folder.folders.map((child): Entry => ({ name: child.name, run: () => steps(child, problems) })),
    ...problems.filter((problem) => parentOf(problem.path) === folder.path).map((problem): Entry => ({ name: problem.path.split('/').at(-1) ?? '', run: () => [{ kind: 'problem', path: problem.path, name: problem.path.split('/').at(-1) ?? '', message: problem.message }] })),
  ];
  return entries.sort((a, b) => collator.compare(a.name, b.name)).flatMap((entry) => entry.run());
}

function findFolder(files: RunnerFiles, path: string): { folder: RunnerFolder; problems: { path: string; message: string }[] } {
  const tree = files.tree();
  let folders = tree.collections;
  let found: RunnerFolder | undefined;
  for (const part of path.split('/')) {
    found = folders.find((folder) => folder.name === part);
    if (found === undefined) throw new RunnerFileNotFound(`No collection or folder "${path}".`);
    folders = found.folders;
  }
  if (found === undefined) throw new RunnerFileNotFound(`No collection or folder "${path}".`);
  return { folder: found, problems: tree.problems.filter((problem) => problem.path.startsWith(`${path}/`)) };
}

/**
 * Runs every saved request of a collection or folder, one after the other, and reports which passed (T17.E6). A request
 * with checks passes when they all pass (T17.E5); one without passes when it gets an answer with a status below 400. One
 * that gets no answer, has a variable with no value, could not be read or extracts nothing where it should fails, and the
 * run goes on. Values a request extracts fill in the `{{variables}}` of the requests after it. Throws when the folder or
 * the environment does not exist.
 */
export async function runCollection(files: RunnerFiles, run: RunnerRun, send: RunnerSender, appUser?: (login: string, url: string) => string): Promise<RunnerRunReport> {
  const { folder, problems } = findFolder(files, run.collection);
  let values: Record<string, string> = {};
  if (run.environment !== undefined) {
    const found = files.values(run.environment);
    if (found === undefined) throw new RunnerSendError(`No environment "${run.environment}".`);
    values = found;
  }
  // The environment's headers and auth, after each request's own and its folders' (T17.E2).
  const defaults = run.environment === undefined ? {} : files.environmentDefaults(run.environment);
  // Folder variables sit under the environment's; the run's own and extracted values sit over both.
  const overrides: Record<string, string> = { ...run.variables };
  const startedAt = new Date().toISOString();
  const began = performance.now();
  const results: RunnerRunResult[] = [];
  const only = run.only === undefined ? undefined : new Set(run.only);
  for (const step of steps(folder, problems)) {
    if (only !== undefined && !only.has(step.path)) continue;
    if (step.kind === 'problem') {
      results.push({ path: step.path, name: step.name, passed: false, error: `Could not be read: ${step.message}` });
      continue;
    }
    let saved;
    try {
      saved = files.readRequest(step.path);
    } catch (error) {
      if (!(error instanceof RunnerSendError || error instanceof RunnerFileNotFound)) throw error;
      results.push({ path: step.path, name: step.name, passed: false, error: `Could not be read: ${error.message}` });
      continue;
    }
    const base = { path: step.path, name: step.name, method: saved.request.method, url: saved.request.url };
    const live = liveKindOf(saved.request.method);
    if (live !== undefined) {
      results.push({ ...base, passed: false, skipped: true, error: `${live === 'websocket' ? 'A WebSocket' : 'An event stream'} stays open, so a run does not send it. Open it on its own.` });
      continue;
    }
    try {
      const inherited = files.inherited(step.path, 'request');
      const variables = { ...inherited.variables, ...values, ...overrides };
      const { request, settings } = prepareSend({ request: withEnvironment(withFolders(saved.request, inherited), defaults), variables, ...(saved.settings === undefined ? {} : { settings: saved.settings }) }, undefined, undefined, undefined, appUser);
      const response = await send(request, settings);
      const answered = { status: response.status, totalMs: response.timing.totalMs, size: response.size };
      const checks = saved.checks ?? [];
      const extracts = saved.extract ?? [];
      if (checks.length === 0 && extracts.length === 0) {
        const passed = response.status < FAILING_STATUS;
        results.push({ ...base, passed, ...answered, ...(passed ? {} : { error: `Answered ${String(response.status)}${response.statusText === '' ? '' : ` ${response.statusText}`}.` }) });
        continue;
      }
      const outcome = runChecks(response, checks, extracts);
      // Without checks of its own, a request that extracts still needs a status below 400.
      const statusFailed = checks.length === 0 && response.status >= FAILING_STATUS;
      Object.assign(overrides, outcome.variables);
      const reasons = [
        ...(statusFailed ? [`Answered ${String(response.status)}${response.statusText === '' ? '' : ` ${response.statusText}`}.`] : []),
        ...outcome.results.filter((result) => !result.passed).map((result) => result.message ?? 'A check failed.'),
        ...(outcome.missing.length === 0 ? [] : [missingMessage(extracts, outcome.missing)]),
      ];
      const extracted = Object.keys(outcome.variables);
      results.push({
        ...base,
        passed: reasons.length === 0,
        ...answered,
        ...(reasons.length === 0 ? {} : { error: reasons.join(' ') }),
        ...(checks.length === 0 ? {} : { checks: outcome.results }),
        ...(extracted.length === 0 ? {} : { extracted }),
      });
    } catch (error) {
      if (!(error instanceof RunnerSendError || error instanceof RunnerNetworkError)) throw error;
      results.push({ ...base, passed: false, error: error.message });
    }
  }
  const passed = results.filter((result) => result.passed).length;
  const skipped = results.filter((result) => result.skipped === true).length;
  return {
    collection: run.collection,
    ...(run.environment === undefined ? {} : { environment: run.environment }),
    startedAt,
    totalMs: Math.round(performance.now() - began),
    total: results.length,
    passed,
    failed: results.length - passed - skipped,
    ...(skipped === 0 ? {} : { skipped }),
    results,
  };
}

/** Text that XML 1.0 can hold, escaped for an attribute or element. Characters XML cannot hold are dropped. */
function xml(text: string): string {
  return text.replace(/[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

const seconds = (ms: number | undefined): string => ((ms ?? 0) / 1000).toFixed(3);

/** The run as JUnit XML, one `<testcase>` per request, for a CI's test results. */
export function junitReport(report: RunnerRunReport): string {
  const suite = report.environment === undefined ? report.collection : `${report.collection} (${report.environment})`;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="${xml(suite)}" tests="${String(report.total)}" failures="${String(report.failed)}" errors="0" time="${seconds(report.totalMs)}">`,
    `  <testsuite name="${xml(suite)}" tests="${String(report.total)}" failures="${String(report.failed)}" errors="0" skipped="${String(report.skipped ?? 0)}" time="${seconds(report.totalMs)}" timestamp="${xml(report.startedAt.replace(/\.\d+Z$/, ''))}">`,
  ];
  for (const result of report.results) {
    const classname = result.path.split('/').slice(0, -1).join('.');
    const open = `    <testcase classname="${xml(classname)}" name="${xml(result.method === undefined ? result.name : `${result.method} ${result.name}`)}" time="${seconds(result.totalMs)}"`;
    if (result.passed) lines.push(`${open}/>`);
    else if (result.skipped === true) lines.push(`${open}>`, `      <skipped message="${xml(result.error ?? 'Skipped.')}"/>`, '    </testcase>');
    else lines.push(`${open}>`, `      <failure message="${xml(result.error ?? 'Failed.')}" type="${result.status === undefined ? 'no-answer' : result.checks?.some((check) => !check.passed) === true ? 'check' : 'status'}"/>`, '    </testcase>');
  }
  lines.push('  </testsuite>', '</testsuites>', '');
  return lines.join('\n');
}

/** The run as text for a terminal: a line per request, then the totals. */
export function formatRunReport(report: RunnerRunReport): string {
  const lines = [`${report.collection}${report.environment === undefined ? '' : ` with ${report.environment}`}`];
  for (const result of report.results) {
    const label = `${result.method === undefined ? '' : `${result.method} `}${result.path}`;
    const checks = result.checks === undefined ? '' : `  ${String(result.checks.length)} check${result.checks.length === 1 ? '' : 's'}`;
    const detail = result.passed ? `${String(result.status)}  ${String(Math.round(result.totalMs ?? 0))} ms${checks}` : (result.error ?? 'Failed.');
    lines.push(`  ${result.passed ? 'pass' : result.skipped === true ? 'skip' : 'FAIL'}  ${label}  ${detail}`);
  }
  lines.push(report.total === 0 ? 'No saved requests to run.' : `${String(report.passed)} passed, ${String(report.failed)} failed, ${report.skipped === undefined ? '' : `${String(report.skipped)} skipped, `}${String(report.total)} in ${String(report.totalMs)} ms.`);
  return `${lines.join('\n')}\n`;
}
