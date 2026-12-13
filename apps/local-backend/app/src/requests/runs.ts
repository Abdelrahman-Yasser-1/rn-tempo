import type { RunnerRunReport, RunnerRunResult } from '../api/admin-api.gen';
import { BRAND } from '../brand';

/** A word for a shell as it is, or in single quotes when it holds anything a shell reads. */
export function shellWord(text: string): string {
  return /^[\w./@:=-]+$/.test(text) ? text : `'${text.replace(/'/g, `'\\''`)}'`;
}

/** The same run from the command line, for CI (R13). Local is the CLI's default environment, so it is left out. */
export function runCommand(dir: string, report: RunnerRunReport): string {
  const parts = [BRAND.packages.cliBin, 'run', shellWord(dir), shellWord(report.collection)];
  if (report.environment !== undefined && report.environment !== 'Local')
    parts.push('--env', shellWord(report.environment));
  parts.push('--junit', 'report.xml');
  return parts.join(' ');
}

/** How a request's checks went, in the words of the Checks column. */
export function checksText(result: RunnerRunResult): string {
  if (result.checks === undefined || result.checks.length === 0) return 'no checks';
  const passed = result.checks.filter((check) => check.passed).length;
  return `${String(passed)} of ${String(result.checks.length)}`;
}

/** The checks in the whole run, for the count at the top. */
export const checkCount = (report: RunnerRunReport): number =>
  report.results.reduce((sum, result) => sum + (result.checks?.length ?? 0), 0);

/** A request that failed, as opposed to one that passed or a live request the run skipped. */
export const isFailure = (result: RunnerRunResult): boolean =>
  !result.passed && result.skipped !== true;

/** The paths of the requests that failed, for Re-run failed. Skipped live requests would only be skipped again. */
export const failedPaths = (report: RunnerRunReport): string[] =>
  report.results.filter(isFailure).map((result) => result.path);

/** A file name for an exported report: the collection's path with its slashes turned to dashes. */
export const reportFileName = (report: RunnerRunReport): string =>
  `${report.collection.replace(/[^\w.-]+/g, '-')}-run`;

/**
 * The report after Re-run failed: each request that ran again takes its new result, the rest keep theirs, and the counts
 * and timing come from the two together.
 */
export function mergeRerun(previous: RunnerRunReport, rerun: RunnerRunReport): RunnerRunReport {
  const again = new Map(rerun.results.map((result) => [result.path, result]));
  const results = previous.results.map((result) => again.get(result.path) ?? result);
  const passed = results.filter((result) => result.passed).length;
  const skipped = results.filter((result) => result.skipped === true).length;
  return {
    ...previous,
    ...(rerun.environment === undefined ? {} : { environment: rerun.environment }),
    startedAt: rerun.startedAt,
    totalMs: results.reduce((sum, result) => sum + (result.totalMs ?? 0), 0),
    total: results.length,
    passed,
    failed: results.length - passed - skipped,
    ...(skipped === 0 ? {} : { skipped }),
    results,
  };
}
