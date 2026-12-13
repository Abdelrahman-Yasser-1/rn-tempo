import { useState } from 'react';

import type { RunnerEnvironment, RunnerEnvironmentDefaults } from '../api/admin-api.gen';
import { errorMessage } from '../lib/errors';

import {
  authOf,
  AuthEditor,
  authSummary,
  fieldsOf,
  HEADER_NAME,
  HeaderRowsEditor,
  headersProblem,
  pairsOf,
  rowsOf,
  type Fields,
  type Kind,
  type Row,
} from './authHeaders';

export type EnvironmentDefaultsProps = Readonly<{
  environment: RunnerEnvironment;
  canWrite: boolean;
  save: (name: string, defaults: RunnerEnvironmentDefaults) => Promise<RunnerEnvironment>;
}>;

/**
 * Headers and auth for every request (T17.E2): what an environment gives each request sent with it, after the
 * request's own and its folders'. Kept in the environment's file, so values name secrets like {{token}}.
 * Mount it with `key` set to what it shows.
 */
export function EnvironmentDefaults({ environment, canWrite, save }: EnvironmentDefaultsProps) {
  const [kind, setKind] = useState<Kind>(environment.auth?.kind ?? 'none');
  const [fields, setFields] = useState<Fields>(() => fieldsOf(environment.auth));
  const [rows, setRows] = useState<Row[]>(() => rowsOf(environment.headers));
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState<{ saving?: boolean; error?: string; saved?: boolean }>({});

  if (!canWrite)
    return (
      <section className="runner-env-defaults" aria-label="Headers and auth for every request">
        <h3 className="runner-section">Headers and auth for every request</h3>
        <p>
          {authSummary(environment.auth).replace(
            'Each request sets its own.',
            'Requests set their own.',
          )}
        </p>
        {environment.headers !== undefined && (
          <ul>
            {environment.headers.map((header) => (
              <li key={header.name}>
                <code>
                  {header.name}: {header.value}
                </code>
              </li>
            ))}
          </ul>
        )}
      </section>
    );

  const problem =
    headersProblem(rows) ??
    (kind === 'apikey' && !HEADER_NAME.test(fields.keyName.trim())
      ? 'The key needs a name, like X-API-Key.'
      : null);
  const changed = () => {
    setDirty(true);
    setState({});
  };
  const submit = async () => {
    const auth = authOf(kind, fields);
    const headers = pairsOf(rows);
    setState({ saving: true });
    try {
      await save(environment.name, {
        ...(headers.length === 0 ? {} : { headers }),
        ...(auth === undefined ? {} : { auth }),
      });
      setDirty(false);
      setState({ saved: true });
    } catch (caught) {
      setState({ error: errorMessage(caught) });
    }
  };

  return (
    <form
      className="runner-env-defaults runner-folder-settings"
      aria-label="Headers and auth for every request"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem === null) void submit();
      }}
    >
      <h3 className="runner-section">Headers and auth for every request</h3>
      <p className="runner-muted">
        Every request sent with {environment.name} gets these, unless it or its folder sets its own.
        They are saved in the environment&apos;s file, so write a token as a secret like{' '}
        {'{{token}}'}.
      </p>
      <AuthEditor
        kind={kind}
        fields={fields}
        noneLabel="None (requests set their own)"
        onKind={(next) => {
          setKind(next);
          changed();
        }}
        onFields={(change) => {
          setFields((previous) => ({ ...previous, ...change }));
          changed();
        }}
      />
      <HeaderRowsEditor
        rows={rows}
        onRows={(next) => {
          setRows(next);
          changed();
        }}
      />
      {problem !== null && <p className="runner-error">{problem}</p>}
      {state.error !== undefined && (
        <p role="alert" className="runner-error">
          Could not save: {state.error}
        </p>
      )}
      <div className="runner-run-actions">
        <button
          type="submit"
          className="primary"
          disabled={!dirty || problem !== null || state.saving === true}
        >
          {state.saving === true ? 'Saving…' : 'Save headers and auth'}
        </button>
        {state.saved === true && (
          <span role="status" className="runner-muted">
            Saved.
          </span>
        )}
      </div>
    </form>
  );
}
