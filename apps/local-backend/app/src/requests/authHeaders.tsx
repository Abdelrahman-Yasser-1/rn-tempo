import type { RunnerFolderAuth, RunnerHeader, RunnerInherited } from '../api/admin-api.gen';

export type Kind = 'none' | RunnerFolderAuth['kind'];
export type Row = Readonly<{ id: number; name: string; value: string }>;
export type Fields = Readonly<{
  token: string;
  username: string;
  password: string;
  keyName: string;
  place: 'header' | 'query';
  value: string;
  user: string;
}>;

export const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,100}$/;
export const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,200}$/;

const KIND_LABELS: Record<Kind, string> = {
  none: 'None (each request sets its own)',
  bearer: 'Bearer token',
  basic: 'Basic',
  apikey: 'API key',
  appuser: 'Act as app user',
};

/** An app user to act as: a user name or email, with no spaces or braces. */
export const APP_USER = /^[^{}\s]{1,64}$/;

export function fieldsOf(auth: RunnerFolderAuth | undefined): Fields {
  return {
    token: auth?.kind === 'bearer' ? auth.token : '',
    username: auth?.kind === 'basic' ? auth.username : '',
    password: auth?.kind === 'basic' ? auth.password : '',
    keyName: auth?.kind === 'apikey' ? auth.name : 'X-API-Key',
    place: auth?.kind === 'apikey' ? auth.place : 'header',
    value: auth?.kind === 'apikey' ? auth.value : '',
    user: auth?.kind === 'appuser' ? auth.user : '',
  };
}

export function authOf(kind: Kind, fields: Fields): RunnerFolderAuth | undefined {
  if (kind === 'bearer') return { kind, token: fields.token };
  if (kind === 'basic') return { kind, username: fields.username, password: fields.password };
  if (kind === 'apikey')
    return { kind, name: fields.keyName.trim(), place: fields.place, value: fields.value };
  if (kind === 'appuser') return { kind, user: fields.user.trim() };
  return undefined;
}

/** What stops the auth from being saved, if anything. */
export function authFieldsProblem(kind: Kind, fields: Fields): string | null {
  if (kind === 'apikey' && !HEADER_NAME.test(fields.keyName.trim()))
    return 'The key needs a name, like X-API-Key.';
  if (kind === 'appuser' && !APP_USER.test(fields.user.trim()))
    return 'Write the user name or email of the app user to act as, with no spaces.';
  return null;
}

/** A line saying what the auth does, as a viewer reads it. */
export function authSummary(auth: RunnerFolderAuth | undefined): string {
  if (auth === undefined) return 'None. Each request sets its own.';
  if (auth.kind === 'bearer')
    return `Bearer token from ${auth.token === '' ? '(empty)' : auth.token}.`;
  if (auth.kind === 'basic')
    return `Basic, as ${auth.username === '' ? '(no user name)' : auth.username}.`;
  if (auth.kind === 'appuser') return `As the app user ${auth.user}, with a new token each send.`;
  return `API key ${auth.name} in the ${auth.place === 'header' ? 'headers' : 'query'}.`;
}

/**
 * Under a request's Headers: the headers its folders and the chosen environment add, and those its own headers
 * replace. A folder's header comes before the environment's of the same name, as the engine sends them (T17.E2).
 */
export function FolderHeadersNote({
  headers,
  own,
  environment,
}: Readonly<{
  headers: RunnerInherited['headers'];
  own: readonly RunnerHeader[];
  environment?: Readonly<{ name: string; headers?: readonly RunnerHeader[] }>;
}>) {
  const fromFolders = headers ?? [];
  const taken = (name: string, list: readonly { name: string }[]) =>
    list.some((header) => header.name.toLowerCase() === name.toLowerCase());
  const fromEnvironment = (environment?.headers ?? [])
    .filter((header) => !taken(header.name, fromFolders))
    .map((header) => ({ ...header, from: `the ${environment?.name ?? ''} environment` }));
  const all = [...fromFolders, ...fromEnvironment];
  if (all.length === 0) return null;
  const who =
    fromFolders.length === 0
      ? 'The environment adds'
      : fromEnvironment.length === 0
        ? 'Its folders add'
        : 'Its folders and the environment add';
  return (
    <div className="runner-muted runner-folder-headers" role="note">
      <p>{who} these headers when they are not set below:</p>
      <ul>
        {all.map((header) => (
          <li key={header.name.toLowerCase()}>
            <code>
              {header.name}: {header.value}
            </code>{' '}
            from {header.from}
            {taken(header.name, own) ? ', replaced by this request’s own' : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The first thing wrong with the headers, or null. */
export function headersProblem(rows: readonly Row[]): string | null {
  const seen = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim();
    if (name === '' && row.value === '') continue;
    if (!HEADER_NAME.test(name)) return `"${name}" is not a header name.`;
    if (seen.has(name.toLowerCase())) return `The header ${name} is listed twice.`;
    seen.add(name.toLowerCase());
  }
  return null;
}

let nextId = 0;
export const rowsOf = (pairs: readonly { name: string; value: string }[] | undefined): Row[] =>
  (pairs ?? []).map((pair) => {
    nextId += 1;
    return { id: nextId, ...pair };
  });
export const pairsOf = (rows: readonly Row[]) =>
  rows
    .filter((row) => row.name.trim() !== '' || row.value !== '')
    .map((row) => ({ name: row.name.trim(), value: row.value }));

export const newRow = (): Row => {
  nextId += 1;
  return { id: nextId, name: '', value: '' };
};

/** The auth picker and its fields, for a folder or an environment. */
export function AuthEditor({
  kind,
  fields,
  onKind,
  onFields,
  noneLabel = KIND_LABELS.none,
}: Readonly<{
  kind: Kind;
  fields: Fields;
  onKind: (kind: Kind) => void;
  onFields: (change: Partial<Fields>) => void;
  noneLabel?: string;
}>) {
  const set = onFields;
  return (
    <>
      <label>
        Type{' '}
        <select
          value={kind}
          onChange={(event) => {
            onKind(event.target.value as Kind);
          }}
        >
          {(Object.keys(KIND_LABELS) as Kind[]).map((item) => (
            <option key={item} value={item}>
              {item === 'none' ? noneLabel : KIND_LABELS[item]}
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
      {kind === 'appuser' && (
        <label>
          App user{' '}
          <input
            value={fields.user}
            placeholder="User name or email"
            spellCheck={false}
            onChange={(event) => {
              set({ user: event.target.value });
            }}
          />
        </label>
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
    </>
  );
}

/** A table of header names and values, with Add header. */
export function HeaderRowsEditor({
  rows,
  onRows,
}: Readonly<{ rows: readonly Row[]; onRows: (rows: Row[]) => void }>) {
  const setRow = (id: number, change: Partial<Row>) => {
    onRows(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));
  };
  return (
    <>
      {rows.length > 0 && (
        <table className="runner-env-table">
          <thead>
            <tr>
              <th>Header</th>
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
                    aria-label={`Header ${String(index + 1)} name`}
                    value={row.name}
                    spellCheck={false}
                    onChange={(event) => {
                      setRow(row.id, { name: event.target.value });
                    }}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Header ${String(index + 1)} value`}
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
                    aria-label={`Remove header ${row.name === '' ? String(index + 1) : row.name}`}
                    onClick={() => {
                      onRows(rows.filter((item) => item.id !== row.id));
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
          onRows([...rows, newRow()]);
        }}
      >
        Add header
      </button>
    </>
  );
}
