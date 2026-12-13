import { useState } from 'react';

import type { RunnerEnvironment } from '../api/admin-api.gen';
import { errorMessage } from '../lib/errors';

export type MyValuesProps = Readonly<{
  environment: RunnerEnvironment;
  canWrite: boolean;
  /** Replaces the values this machine sends with over the environment's own; an empty value drops one. */
  save: (name: string, overrides: Record<string, string>) => Promise<RunnerEnvironment>;
}>;

const startOf = (environment: RunnerEnvironment): Record<string, string> =>
  Object.fromEntries(
    environment.variables
      .filter((variable) => variable.secret !== true)
      .map((variable) => [variable.name, variable.override ?? '']),
  );

/**
 * My values on this machine (T17.E1 local overrides): a value typed here is sent instead of the environment's own,
 * from this machine only. It is kept in the backend's .data folder, so the shared environment file never changes.
 */
export function MyValues({ environment, canWrite, save }: MyValuesProps) {
  const plain = environment.variables.filter((variable) => variable.secret !== true);
  const [values, setValues] = useState<Record<string, string>>(() => startOf(environment));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (plain.length === 0) return null;
  const start = startOf(environment);
  const dirty = plain.some((variable) => (values[variable.name] ?? '') !== start[variable.name]);
  const set = plain.filter((variable) => (variable.override ?? '') !== '').length;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await save(environment.name, values);
      setValues(startOf(saved));
      setNote('Saved. Only this machine sends with these values.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="runner-my-values" aria-label="My values on this machine">
      <h3 className="runner-section">My values on this machine</h3>
      <p className="runner-muted">
        {set === 0
          ? 'Type a value to send with it instead of the one above, from this machine only. The environment file stays as it is.'
          : `${String(set)} ${set === 1 ? 'value is' : 'values are'} set here and sent instead of the ones above, from this machine only.`}
      </p>
      <table className="runner-env-table" aria-label={`My values for ${environment.name}`}>
        <thead>
          <tr>
            <th scope="col">Variable</th>
            <th scope="col">My value</th>
          </tr>
        </thead>
        <tbody>
          {plain.map((variable) => (
            <tr key={variable.name}>
              <td>{variable.name}</td>
              <td>
                <input
                  aria-label={`My value for ${variable.name}`}
                  spellCheck={false}
                  autoComplete="off"
                  readOnly={!canWrite}
                  placeholder={variable.value ?? ''}
                  value={values[variable.name] ?? ''}
                  onChange={(event) => {
                    setValues({ ...values, [variable.name]: event.target.value });
                    setNote(null);
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {canWrite && (
        <div className="runner-row-actions">
          {set > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setValues(Object.fromEntries(plain.map((variable) => [variable.name, ''])));
                setNote(null);
              }}
            >
              Clear my values
            </button>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy || !dirty}
            onClick={() => {
              void submit();
            }}
          >
            {busy ? 'Saving…' : 'Save my values'}
          </button>
        </div>
      )}
      {note !== null && (
        <p className="runner-muted" role="status">
          {note}
        </p>
      )}
      {error !== null && (
        <p className="runner-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
