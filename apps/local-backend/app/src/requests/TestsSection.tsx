import type {
  RunnerCheck,
  RunnerCheckOp,
  RunnerCheckSource,
  RunnerExtract,
} from '../api/admin-api.gen';

import {
  CHECK_OPS,
  CHECK_SOURCES,
  checkProblem,
  extractProblem,
  needsPath,
  needsValue,
  newCheck,
  newExtract,
} from './checks';

export type TestsSectionProps = Readonly<{
  checks: readonly RunnerCheck[];
  extract: readonly RunnerExtract[];
  onChange: (checks: readonly RunnerCheck[], extract: readonly RunnerExtract[]) => void;
  /** Runs the checks on the last response again; left out when there is no response yet. */
  onRun?: () => void;
  running: boolean;
}>;

const replaceAt = <T,>(list: readonly T[], index: number, item: T): T[] =>
  list.map((current, at) => (at === index ? item : current));
const removeAt = <T,>(list: readonly T[], index: number): T[] =>
  list.filter((_, at) => at !== index);

/** Tests (T17.E5): checks on the response and values copied into variables, set in a form with no code. */
export function TestsSection({ checks, extract, onChange, onRun, running }: TestsSectionProps) {
  const setCheck = (index: number, change: Partial<RunnerCheck>) => {
    onChange(replaceAt(checks, index, { ...checks[index], ...change } as RunnerCheck), extract);
  };
  const setExtract = (index: number, change: Partial<RunnerExtract>) => {
    onChange(checks, replaceAt(extract, index, { ...extract[index], ...change } as RunnerExtract));
  };
  return (
    <div className="runner-auth runner-tests">
      <div className="runner-auth-fields">
        <h3 className="runner-section">Checks</h3>
        {checks.length === 0 ? (
          <p className="runner-muted">
            With no checks, a collection run passes this request when its status is below 400.
          </p>
        ) : (
          <ol className="runner-check-list" aria-label="Checks">
            {checks.map((check, index) => {
              const problem = checkProblem(check);
              const number = String(index + 1);
              return (
                <li key={index} className="runner-check-row">
                  <select
                    aria-label={`Check ${number} reads`}
                    value={check.source}
                    onChange={(event) => {
                      setCheck(index, { source: event.target.value as RunnerCheckSource });
                    }}
                  >
                    {CHECK_SOURCES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  {needsPath(check.source) && (
                    <input
                      aria-label={`Check ${number} ${check.source === 'header' ? 'header name' : 'JSON path'}`}
                      placeholder={check.source === 'header' ? 'Content-Type' : 'data.token'}
                      spellCheck={false}
                      value={check.path ?? ''}
                      onChange={(event) => {
                        setCheck(index, { path: event.target.value });
                      }}
                    />
                  )}
                  <select
                    aria-label={`Check ${number} compares`}
                    value={check.op}
                    onChange={(event) => {
                      setCheck(index, { op: event.target.value as RunnerCheckOp });
                    }}
                  >
                    {CHECK_OPS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  {needsValue(check.op) && (
                    <input
                      aria-label={`Check ${number} value`}
                      spellCheck={false}
                      value={check.value ?? ''}
                      onChange={(event) => {
                        setCheck(index, { value: event.target.value });
                      }}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`Remove check ${number}`}
                    onClick={() => {
                      onChange(removeAt(checks, index), extract);
                    }}
                  >
                    Remove
                  </button>
                  {problem !== null && <p className="runner-problem">{problem}</p>}
                </li>
              );
            })}
          </ol>
        )}
        <div className="runner-row-actions">
          <button
            type="button"
            disabled={checks.length >= 50}
            onClick={() => {
              onChange([...checks, newCheck()], extract);
            }}
          >
            Add check
          </button>
        </div>
        <h3 className="runner-section">Variables</h3>
        {extract.length === 0 ? (
          <p className="runner-muted">
            Copy a value from the response, like a login token, for the requests after this one.
          </p>
        ) : (
          <ol className="runner-check-list" aria-label="Variables">
            {extract.map((item, index) => {
              const problem = extractProblem(item, extract);
              const number = String(index + 1);
              return (
                <li key={index} className="runner-check-row">
                  <input
                    aria-label={`Variable ${number} name`}
                    placeholder="token"
                    spellCheck={false}
                    value={item.variable}
                    onChange={(event) => {
                      setExtract(index, { variable: event.target.value });
                    }}
                  />
                  <span className="runner-muted">from</span>
                  <select
                    aria-label={`Variable ${number} reads`}
                    value={item.source}
                    onChange={(event) => {
                      setExtract(index, { source: event.target.value as RunnerExtract['source'] });
                    }}
                  >
                    <option value="json">JSON value</option>
                    <option value="header">Header</option>
                  </select>
                  <input
                    aria-label={`Variable ${number} ${item.source === 'header' ? 'header name' : 'JSON path'}`}
                    placeholder={item.source === 'header' ? 'Location' : 'data.token'}
                    spellCheck={false}
                    value={item.path}
                    onChange={(event) => {
                      setExtract(index, { path: event.target.value });
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove variable ${number}`}
                    onClick={() => {
                      onChange(checks, removeAt(extract, index));
                    }}
                  >
                    Remove
                  </button>
                  {problem !== null && <p className="runner-problem">{problem}</p>}
                </li>
              );
            })}
          </ol>
        )}
        <div className="runner-row-actions">
          <button
            type="button"
            disabled={extract.length >= 20}
            onClick={() => {
              onChange(checks, [...extract, newExtract()]);
            }}
          >
            Add variable
          </button>
        </div>
      </div>
      <aside className="runner-aside" aria-label="About tests">
        <h3 className="runner-section">When they run</h3>
        <p className="runner-muted">
          Checks run after each send, and the results show under Tests in the response. A collection
          run uses the same checks. Rows that aren&apos;t finished are left out when you run or
          save.
        </p>
        <p className="runner-muted">
          In the response, choose a value under Tree to copy its path for a check.
        </p>
        <button type="button" disabled={onRun === undefined || running} onClick={onRun}>
          {running ? 'Running checks…' : 'Run checks again'}
        </button>
      </aside>
    </div>
  );
}
