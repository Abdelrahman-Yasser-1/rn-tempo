import { useState } from 'react';

import type { RunnerFolderAuth, RunnerFolderSettings } from '../api/admin-api.gen';

type Kind = 'none' | RunnerFolderAuth['kind'];
type Row = Readonly<{ id: number; name: string; value: string }>;
type Fields = Readonly<{
  token: string;
  username: string;
  password: string;
  keyName: string;
  place: 'header' | 'query';
  value: string;
}>;

const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,200}$/;

const KIND_LABELS: Record<Kind, string> = {
  none: 'None (each request sets its own)',
  bearer: 'Bearer token',
  basic: 'Basic',
  apikey: 'API key',
};

function fieldsOf(auth: RunnerFolderAuth | undefined): Fields {
  return {
    token: auth?.kind === 'bearer' ? auth.token : '',
    username: auth?.kind === 'basic' ? auth.username : '',
    password: auth?.kind === 'basic' ? auth.password : '',
    keyName: auth?.kind === 'apikey' ? auth.name : 'X-API-Key',
    place: auth?.kind === 'apikey' ? auth.place : 'header',
    value: auth?.kind === 'apikey' ? auth.value : '',
  };
}

function authOf(kind: Kind, fields: Fields): RunnerFolderAuth | undefined {
  if (kind === 'bearer') return { kind, token: fields.token };
  if (kind === 'basic') return { kind, username: fields.username, password: fields.password };
  if (kind === 'apikey')
    return { kind, name: fields.keyName.trim(), place: fields.place, value: fields.value };
  return undefined;
}

/** A line saying what the auth does, as a viewer reads it. */
export function authSummary(auth: RunnerFolderAuth | undefined): string {
  if (auth === undefined) return 'None. Each request sets its own.';
  if (auth.kind === 'bearer')
    return `Bearer token from ${auth.token === '' ? '(empty)' : auth.token}.`;
  if (auth.kind === 'basic')
    return `Basic, as ${auth.username === '' ? '(no user name)' : auth.username}.`;
  return `API key ${auth.name} in the ${auth.place === 'header' ? 'headers' : 'query'}.`;
}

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

let nextId = 0;
const rowsOf = (settings: RunnerFolderSettings | undefined): Row[] =>
  (settings?.variables ?? []).map((variable) => {
    nextId += 1;
    return { id: nextId, ...variable };
  });

export type FolderSettingsProps = Readonly<{
  /** The folder's settings, or undefined while they load. */
  settings: RunnerFolderSettings | undefined;
  canWrite: boolean;
  onSave: (settings: RunnerFolderSettings) => Promise<void>;
}>;

/**
 * A folder's own variables and auth (R10), kept in its `.folder.json`: every request inside gets the variables (under
 * the environment's) and, unless it sets its own, the auth. Mount it with `key` set to the settings it shows.
 */
export function FolderSettings({ settings, canWrite, onSave }: FolderSettingsProps) {
  const [rows, setRows] = useState<Row[]>(() => rowsOf(settings));
  const [kind, setKind] = useState<Kind>(settings?.auth?.kind ?? 'none');
  const [fields, setFields] = useState<Fields>(() => fieldsOf(settings?.auth));
  const [state, setState] = useState<{ saving?: boolean; error?: string; saved?: boolean }>({});
  if (settings === undefined) return <p className="runner-muted">Loading folder settings…</p>;

  const problem =
    variablesProblem(rows) ??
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
    setState({ saving: true });
    onSave({
      path: settings.path,
      variables: rows
        .filter((row) => row.name.trim() !== '' || row.value !== '')
        .map((row) => ({ name: row.name.trim(), value: row.value })),
      ...(auth === undefined ? {} : { auth }),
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
          nextId += 1;
          setRows((previous) => [...previous, { id: nextId, name: '', value: '' }]);
        }}
      >
        Add variable
      </button>

      <h3>Auth for this folder</h3>
      <p className="runner-muted">
        Inherited by every request inside unless it sets its own. Saved in the folder&apos;s
        .folder.json, so write a real token as an environment secret like {'{{token}}'}.
      </p>
      <label>
        Type{' '}
        <select
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as Kind);
            setState({});
          }}
        >
          {(Object.keys(KIND_LABELS) as Kind[]).map((item) => (
            <option key={item} value={item}>
              {KIND_LABELS[item]}
            </option>
          ))}
        </select>
      </label>
      {kind === 'bearer' && (
        <label>
          Token{' '}
          <input
            value={fields.token}
            placeholder="{{token}}"
            spellCheck={false}
            onChange={(event) => {
              set({ token: event.target.value });
            }}
          />
        </label>
      )}
      {kind === 'basic' && (
        <>
          <label>
            User name{' '}
            <input
              value={fields.username}
              spellCheck={false}
              onChange={(event) => {
                set({ username: event.target.value });
              }}
            />
          </label>
          <label>
            Password{' '}
            <input
              value={fields.password}
              placeholder="{{password}}"
              spellCheck={false}
              onChange={(event) => {
                set({ password: event.target.value });
              }}
            />
          </label>
        </>
      )}
      {kind === 'apikey' && (
        <>
          <label>
            Key name{' '}
            <input
              value={fields.keyName}
              spellCheck={false}
              onChange={(event) => {
                set({ keyName: event.target.value });
              }}
            />
          </label>
          <label>
            Send in{' '}
            <select
              value={fields.place}
              onChange={(event) => {
                set({ place: event.target.value === 'query' ? 'query' : 'header' });
              }}
            >
              <option value="header">Headers</option>
              <option value="query">Query</option>
            </select>
          </label>
          <label>
            Value{' '}
            <input
              value={fields.value}
              placeholder="{{apiKey}}"
              spellCheck={false}
              onChange={(event) => {
                set({ value: event.target.value });
              }}
            />
          </label>
        </>
      )}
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
