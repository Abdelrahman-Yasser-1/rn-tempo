import { useState } from 'react';

import type { RunnerFolderSettings } from '../api/admin-api.gen';

import {
  authOf,
  AuthEditor,
  authSummary,
  fieldsOf,
  HEADER_NAME,
  HeaderRowsEditor,
  headersProblem,
  newRow,
  pairsOf,
  rowsOf,
  VARIABLE_NAME,
  type Fields,
  type Kind,
  type Row,
} from './authHeaders';

export { authSummary, FolderHeadersNote, headersProblem } from './authHeaders';

/** The first thing wrong with the variables, or null. */
function variablesProblem(rows: readonly Row[]): string | null {
  const seen = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim();
    if (name === '' && row.value === '') continue;
    if (!VARIABLE_NAME.test(name))
      return `"${name}" is not a variable name: use letters, digits, _ . and -.`;
    if (seen.has(name)) return `${name} is listed twice.`;
    seen.add(name);
  }
  return null;
}

export type FolderSettingsProps = Readonly<{
  /** The folder's settings, or undefined while they load. */
  settings: RunnerFolderSettings | undefined;
  canWrite: boolean;
  onSave: (settings: RunnerFolderSettings) => Promise<void>;
}>;

/**
 * A folder's own variables, auth and headers (R10), kept in its `.folder.json`: every request inside gets the variables
 * (under the environment's) and, unless it sets its own, the auth and each header. Mount it with `key` set to the settings it shows.
 */
export function FolderSettings({ settings, canWrite, onSave }: FolderSettingsProps) {
  const [rows, setRows] = useState<Row[]>(() => rowsOf(settings?.variables));
  const [headerRows, setHeaderRows] = useState<Row[]>(() => rowsOf(settings?.headers));
  const [kind, setKind] = useState<Kind>(settings?.auth?.kind ?? 'none');
  const [fields, setFields] = useState<Fields>(() => fieldsOf(settings?.auth));
  const [state, setState] = useState<{ saving?: boolean; error?: string; saved?: boolean }>({});
  if (settings === undefined) return <p className="runner-muted">Loading folder settings…</p>;

  const problem =
    variablesProblem(rows) ??
    headersProblem(headerRows) ??
    (kind === 'apikey' && !HEADER_NAME.test(fields.keyName.trim())
      ? 'The key needs a name, like X-API-Key.'
      : null);
  const set = (change: Partial<Fields>) => {
    setFields((previous) => ({ ...previous, ...change }));
    setState({});
  };
  const setRow = (id: number, change: Partial<Row>) => {
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, ...change } : row)));
    setState({});
  };
  const save = () => {
    const auth = authOf(kind, fields);
    const headers = pairsOf(headerRows);
    setState({ saving: true });
    onSave({
      path: settings.path,
      variables: pairsOf(rows),
      ...(auth === undefined ? {} : { auth }),
      ...(headers.length === 0 ? {} : { headers }),
    }).then(
      () => {
        setState({ saved: true });
      },
      (reason: unknown) => {
        setState({ error: reason instanceof Error ? reason.message : String(reason) });
      },
    );
  };

  if (!canWrite)
    return (
      <div className="runner-folder-settings">
        <h3>Folder variables</h3>
        {settings.variables.length === 0 ? (
          <p className="runner-muted">None.</p>
        ) : (
          <table className="runner-env-table">
            <thead>
              <tr>
                <th>Variable</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {settings.variables.map((variable) => (
                <tr key={variable.name}>
                  <td>{variable.name}</td>
                  <td>{variable.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <h3>Auth for this folder</h3>
        <p>{authSummary(settings.auth)}</p>
        <h3>Folder headers</h3>
        {settings.headers === undefined ? (
          <p className="runner-muted">None.</p>
        ) : (
          <table className="runner-env-table">
            <thead>
              <tr>
                <th>Header</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {settings.headers.map((header) => (
                <tr key={header.name}>
                  <td>{header.name}</td>
                  <td>{header.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );

  return (
    <form
      className="runner-folder-settings"
      aria-label="Folder settings"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem === null) save();
      }}
    >
      <h3>Folder variables</h3>
      <p className="runner-muted">
        Every request inside can use these as {'{{name}}'}. The active environment&apos;s values win
        over them.
      </p>
      {rows.length > 0 && (
        <table className="runner-env-table">
          <thead>
            <tr>
              <th>Variable</th>
              <th>Value</th>
              <th>
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td>
                  <input
                    aria-label={`Variable ${String(index + 1)} name`}
                    value={row.name}
                    spellCheck={false}
                    onChange={(event) => {
                      setRow(row.id, { name: event.target.value });
                    }}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Variable ${String(index + 1)} value`}
                    value={row.value}
                    spellCheck={false}
                    onChange={(event) => {
                      setRow(row.id, { value: event.target.value });
                    }}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    aria-label={`Remove ${row.name === '' ? `variable ${String(index + 1)}` : row.name}`}
                    onClick={() => {
                      setRows((previous) => previous.filter((item) => item.id !== row.id));
                      setState({});
                    }}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button
        type="button"
        onClick={() => {
          setRows((previous) => [...previous, newRow()]);
        }}
      >
        Add variable
      </button>

      <h3>Auth for this folder</h3>
      <p className="runner-muted">
        Inherited by every request inside unless it sets its own. Saved in the folder&apos;s
        .folder.json, so write a real token as an environment secret like {'{{token}}'}.
      </p>
      <AuthEditor
        kind={kind}
        fields={fields}
        onKind={(next) => {
          setKind(next);
          setState({});
        }}
        onFields={set}
      />
      <h3>Folder headers</h3>
      <p className="runner-muted">
        Sent by every request inside that doesn&apos;t set a header of the same name. An inner
        folder&apos;s win over an outer one&apos;s. Values can use {'{{variables}}'}.
      </p>
      <HeaderRowsEditor
        rows={headerRows}
        onRows={(next) => {
          setHeaderRows(next);
          setState({});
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
          disabled={problem !== null || state.saving === true}
        >
          {state.saving === true ? 'Saving…' : 'Save folder settings'}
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
