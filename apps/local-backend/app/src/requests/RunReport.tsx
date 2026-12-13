import { useState } from 'react';

import type { RunnerRunReport } from '../api/admin-api.gen';
import { formatSize, statusTone } from './model';
import { checkCount, checksText, failedPaths, isFailure, runCommand } from './runs';

export type RunReportProps = Readonly<{
  /** The backend's folder, for the CLI command. */
  dir: string;
  report: RunnerRunReport | undefined;
  /** What is running now, before its report arrives. */
  running?: string;
  error?: string;
  canWrite: boolean;
  onRerun: (only: string[]) => void;
  onExport: (kind: 'json' | 'junit') => Promise<string | null>;
  onOpen: (path: string) => void;
  onClose: () => void;
}>;

const time = (startedAt: string): string =>
  new Date(startedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)} s`;

/**
 * Run report (R13, T17.E6): a collection or folder run, a row per request with its status, checks and time, what
 * failed and why, Re-run failed, Export as JSON or JUnit, and the same run as a CLI command for CI.
 */
export function RunReport({
  dir,
  report,
  running,
  error,
  canWrite,
  onRerun,
  onExport,
  onOpen,
  onClose,
}: RunReportProps) {
  const [note, setNote] = useState<{ text: string; failed?: boolean }>();
  const title = report?.collection ?? running ?? '';
  const copyCommand = () => {
    if (report === undefined) return;
    navigator.clipboard.writeText(runCommand(dir, report)).then(
      () => {
        setNote({ text: 'Copied the CLI command.' });
      },
      () => {
        setNote({ text: 'The clipboard refused the command.', failed: true });
      },
    );
  };
  const exportAs = (kind: 'json' | 'junit') => {
    onExport(kind).then(
      (saved) => {
        if (saved !== null) setNote({ text: `Saved ${saved}.` });
      },
      (failure: unknown) => {
        setNote({
          text: `Could not export: ${failure instanceof Error ? failure.message : String(failure)}`,
          failed: true,
        });
      },
    );
  };
  const failed = report === undefined ? [] : failedPaths(report);
  const slowest =
    report === undefined ? 0 : Math.max(1, ...report.results.map((result) => result.totalMs ?? 0));

  return (
    <section className="runner-run" aria-label={`Run of ${title}`}>
      <header className="runner-run-head">
        <div>
          <h2>Run · {title}</h2>
          {report !== undefined && (
            <p className="runner-muted">
              {[
                report.environment ?? 'no environment',
                time(report.startedAt),
                `${String(report.total)} request${report.total === 1 ? '' : 's'}`,
                seconds(report.totalMs),
              ].join(' · ')}
            </p>
          )}
        </div>
        <div className="runner-run-actions">
          <button type="button" disabled={report === undefined} onClick={copyCommand}>
            Copy CLI command
          </button>
          <button
            type="button"
            disabled={report === undefined}
            onClick={() => {
              exportAs('json');
            }}
          >
            Export JSON
          </button>
          <button
            type="button"
            disabled={report === undefined}
            onClick={() => {
              exportAs('junit');
            }}
          >
            Export JUnit
          </button>
          {canWrite && (
            <button
              type="button"
              className="primary"
              disabled={failed.length === 0 || running !== undefined}
              onClick={() => {
                onRerun(failed);
              }}
            >
              Re-run failed
            </button>
          )}
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </header>
      {note !== undefined && (
        <p
          role={note.failed === true ? 'alert' : 'status'}
          className={note.failed === true ? 'runner-error' : 'runner-muted'}
        >
          {note.text}
        </p>
      )}
      {running !== undefined && (
        <p className="runner-muted" role="status">
          Running {running}…
        </p>
      )}
      {error !== undefined && (
        <p role="alert" className="runner-error">
          The run could not start: {error}
        </p>
      )}
      {report !== undefined && report.total === 0 && (
        <p className="runner-muted">There are no saved requests to run here.</p>
      )}
      {report !== undefined && report.total > 0 && (
        <>
          <div className="runner-run-counts">
            <div>
              <strong className="runner-run-big ok">{report.passed}</strong> passed
            </div>
            <div>
              <strong className="runner-run-big bad">{report.failed}</strong> failed
            </div>
            {report.skipped !== undefined && (
              <div title="Live requests stay open, so a run does not send them.">
                <strong className="runner-run-big">{report.skipped}</strong> skipped
              </div>
            )}
            <div>
              <strong className="runner-run-big">{checkCount(report)}</strong> checks
            </div>
            <div className="runner-run-bar" aria-hidden="true">
              <i
                className="ok"
                style={{ width: `${String((report.passed / report.total) * 100)}%` }}
              />
              <i
                className="bad"
                style={{ width: `${String((report.failed / report.total) * 100)}%` }}
              />
            </div>
          </div>
          <table className="runner-run-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Request</th>
                <th>Status</th>
                <th>Checks</th>
                <th>Time</th>
                <th>Timing</th>
              </tr>
            </thead>
            <tbody>
              {report.results.map((result, index) => (
                <tr key={result.path} className={isFailure(result) ? 'failed' : undefined}>
                  <td>{index + 1}</td>
                  <td>
                    <button
                      type="button"
                      className="runner-run-open"
                      title={`Open ${result.path}`}
                      onClick={() => {
                        onOpen(result.path);
                      }}
                    >
                      {result.method !== undefined && (
                        <span className={`runner-method m-${result.method.toLowerCase()}`}>
                          {result.method === 'DELETE' ? 'DEL' : result.method}
                        </span>
                      )}
                      {result.name}
                    </button>
                  </td>
                  <td>
                    {result.skipped === true ? (
                      <span className="runner-muted" title={result.error}>
                        skipped
                      </span>
                    ) : result.status === undefined ? (
                      <span className="runner-muted">no answer</span>
                    ) : (
                      <span className={`runner-status ${statusTone(result.status)}`}>
                        {result.status}
                      </span>
                    )}
                  </td>
                  <td
                    className={
                      result.checks?.some((check) => !check.passed) === true
                        ? 'runner-run-bad'
                        : undefined
                    }
                  >
                    {checksText(result)}
                  </td>
                  <td>
                    {result.totalMs === undefined ? '' : `${String(Math.round(result.totalMs))} ms`}
                    {result.size === undefined ? '' : ` · ${formatSize(result.size)}`}
                  </td>
                  <td>
                    <div className="runner-run-timing" aria-hidden="true">
                      <i
                        className={isFailure(result) ? 'bad' : undefined}
                        style={{ width: `${String(((result.totalMs ?? 0) / slowest) * 100)}%` }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.results.filter(isFailure).map((result) => (
            <div key={result.path} className="runner-run-failure" role="note">
              <span>
                <b>{result.name}:</b> {result.error ?? 'Failed.'}
              </span>
              <button
                type="button"
                aria-label={`Open ${result.name}`}
                onClick={() => {
                  onOpen(result.path);
                }}
              >
                Open request
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
