import { useState } from 'react';

import type {
  RunnerEnvironment,
  RunnerEnvironmentDefaults,
  RunnerVariable,
} from '../api/admin-api.gen';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { errorMessage } from '../lib/errors';
import { Modal } from '../ui/Modal';

import { EnvironmentDefaults } from './EnvironmentDefaults';
import { MyValues } from './MyValues';

import {
  environmentNameProblem,
  mergeRows,
  newRow,
  parseDotEnv,
  rowsOf,
  rowsProblem,
  toDotEnv,
  variablesInput,
  type EnvRow,
} from './environments';

export type EnvironmentsEditorProps = Readonly<{
  environments: readonly RunnerEnvironment[];
  /** The environment the requests send with. */
  active: string;
  /** The environment shown when the editor opens. */
  initial: string;
  canWrite: boolean;
  /** Where the backend keeps secret values: the Mac keychain or its .data folder. */
  secretsIn?: 'keychain' | 'file';
  /** How many open requests use each variable. */
  usage: ReadonlyMap<string, number>;
  save: (name: string, variables: RunnerVariable[]) => Promise<RunnerEnvironment>;
  remove: (name: string) => Promise<void>;
  onSetActive: (name: string) => void;
  onClose: () => void;
  /** Forgets the token a sign-in kept in Local. */
  forgetToken?: () => Promise<void>;
  /** Saves the values this machine sends with over an environment's own (local overrides). */
  saveOverrides?: (name: string, overrides: Record<string, string>) => Promise<RunnerEnvironment>;
  /** Saves the headers and auth an environment gives every request sent with it. */
  saveDefaults?: (name: string, defaults: RunnerEnvironmentDefaults) => Promise<RunnerEnvironment>;
}>;

type Pending = { kind: 'switch'; name: string } | { kind: 'close' } | { kind: 'delete' };

/** Environments (R9, T17.E1): the variables of each environment, edited in a table, with secrets masked. */
export function EnvironmentsEditor(props: EnvironmentsEditorProps) {
  const { active, canWrite, usage } = props;
  // Created and deleted here, until the list is read again.
  const [added, setAdded] = useState<readonly RunnerEnvironment[]>([]);
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const environments = [
    ...props.environments.filter((item) => !removed.includes(item.name)),
    ...added.filter(
      (item) =>
        !removed.includes(item.name) &&
        !props.environments.some((known) => known.name === item.name),
    ),
  ];
  const [selected, setSelected] = useState(props.initial);
  const environment =
    environments.find((item) => item.name === selected) ?? environments[0] ?? undefined;
  const [rows, setRows] = useState<readonly EnvRow[]>(() =>
    environment === undefined ? [] : rowsOf(environment),
  );
  const [dirty, setDirty] = useState(false);
  const [showSecrets, setShowSecrets] = useState(false);
  const [pasting, setPasting] = useState<string | null>(null);
  const [naming, setNaming] = useState<'new' | 'duplicate' | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (environment === undefined)
    return (
      <section className="runner-envs" aria-label="Environments">
        <p className="runner-muted">No environments yet.</p>
      </section>
    );
  const builtIn = environment.builtIn === true;
  const editable = canWrite && !builtIn;
  const problem = rowsProblem(rows);
  const named = rows.filter((row) => row.name.trim() !== '');
  const secrets = named.filter((row) => row.secret).length;
  const unset = [...usage.keys()].filter(
    (name) =>
      !named.some(
        (row) => row.name.trim() === name && (row.secret ? row.stored || row.typed : true),
      ),
  );

  const show = (name: string, list = environments) => {
    const next = list.find((item) => item.name === name);
    setSelected(name);
    setRows(next === undefined ? [] : rowsOf(next));
    setDirty(false);
    setPasting(null);
    setError(null);
    setNote(null);
  };
  const edit = (next: readonly EnvRow[]) => {
    setRows(next);
    setDirty(true);
    setNote(null);
  };
  const setRow = (id: string, change: Partial<EnvRow>) => {
    edit(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));
  };
  const save = async () => {
    if (problem !== null) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await props.save(environment.name, variablesInput(rows));
      setRows(rowsOf(saved));
      setDirty(false);
      setNote('Saved.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  const create = async (name: string) => {
    setBusy(true);
    setError(null);
    try {
      const variables = naming === 'duplicate' ? variablesInput(rows) : [];
      let saved = await props.save(name, variables);
      // A copy also gets the headers and auth the environment gives its requests (T17.E2).
      if (
        naming === 'duplicate' &&
        props.saveDefaults !== undefined &&
        (environment.headers !== undefined || environment.auth !== undefined)
      ) {
        saved = await props.saveDefaults(saved.name, {
          ...(environment.headers === undefined ? {} : { headers: environment.headers }),
          ...(environment.auth === undefined ? {} : { auth: environment.auth }),
        });
      }
      setNaming(null);
      setAdded((previous) => [...previous, saved]);
      setRemoved((previous) => previous.filter((name) => name !== saved.name));
      show(saved.name, [...environments, saved]);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  const confirm = async () => {
    const what = pending;
    setPending(null);
    if (what === null) return;
    if (what.kind === 'switch') show(what.name);
    else if (what.kind === 'close') props.onClose();
    else {
      setBusy(true);
      try {
        await props.remove(environment.name);
        setRemoved((previous) => [...previous, environment.name]);
        const rest = environments.filter((item) => item.name !== environment.name);
        show(rest[0]?.name ?? '', rest);
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setBusy(false);
      }
    }
  };
  const exportEnv = () => {
    void navigator.clipboard
      .writeText(toDotEnv(environment))
      .then(() => {
        setNote(
          secrets > 0
            ? 'Copied as .env. Secrets are written as their {{name}}, so their values stay here.'
            : 'Copied as .env.',
        );
      })
      .catch(() => {
        setNote('Could not copy to the clipboard.');
      });
  };

  return (
    <section className="runner-envs" aria-label="Environments">
      <nav className="runner-env-nav" aria-label="Environment list">
        <ul>
          {environments.map((item) => (
            <li key={item.name}>
              <button
                type="button"
                aria-current={item.name === environment.name ? 'true' : undefined}
                onClick={() => {
                  if (item.name === environment.name) return;
                  if (dirty) setPending({ kind: 'switch', name: item.name });
                  else show(item.name);
                }}
              >
                <span className="runner-env-dot" aria-hidden="true" />
                <span>{item.name}</span>
                <span className="runner-count">
                  {item.name === active ? 'active' : item.variables.length}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {canWrite && (
          <button
            type="button"
            onClick={() => {
              setNaming('new');
            }}
          >
            New environment
          </button>
        )}
      </nav>
      <div className="runner-env-main">
        <div className="runner-env-head">
          <div>
            <h2>{environment.name}</h2>
            <p className="runner-muted">
              {named.length} {named.length === 1 ? 'variable' : 'variables'} · {secrets}{' '}
              {secrets === 1 ? 'secret' : 'secrets'}
              {environment.name === active ? ' · active' : ''}
            </p>
          </div>
          <div className="runner-env-actions">
            <button
              type="button"
              onClick={() => {
                if (dirty) setPending({ kind: 'close' });
                else props.onClose();
              }}
            >
              Back to requests
            </button>
            <button type="button" onClick={exportEnv}>
              Export .env
            </button>
            {canWrite && (
              <button
                type="button"
                disabled={dirty}
                onClick={() => {
                  setNaming('duplicate');
                }}
              >
                Duplicate
              </button>
            )}
            {editable && (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setPending({ kind: 'delete' });
                }}
              >
                Delete
              </button>
            )}
            {editable && dirty && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    show(environment.name);
                  }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy || problem !== null}
                  onClick={() => {
                    void save();
                  }}
                >
                  {busy ? 'Saving…' : 'Save'}
                </button>
              </>
            )}
            <button
              type="button"
              className={dirty ? undefined : 'primary'}
              disabled={environment.name === active}
              onClick={() => {
                props.onSetActive(environment.name);
              }}
            >
              {environment.name === active ? 'Active' : 'Set active'}
            </button>
          </div>
        </div>
        {builtIn && (
          <p className="runner-muted">
            Local is built in: its baseUrl is this backend’s address. Duplicate it to make an
            environment you can change.
          </p>
        )}
        {builtIn && (
          <div className="runner-local-token-row">
            <p className="runner-muted">
              {environment.variables.some((variable) => variable.name === 'token')
                ? 'Sending to this backend’s login kept its token as {{token}}. Signing out forgets it.'
                : 'Send to this backend’s login and its token is kept here as {{token}}.'}
            </p>
            {canWrite &&
              props.forgetToken !== undefined &&
              environment.variables.some((variable) => variable.name === 'token') && (
                <button
                  type="button"
                  onClick={() => {
                    void props.forgetToken?.();
                  }}
                >
                  Forget the token
                </button>
              )}
          </div>
        )}
        <label className="runner-inline">
          <input
            type="checkbox"
            checked={showSecrets}
            onChange={(event) => {
              setShowSecrets(event.target.checked);
            }}
          />
          Show secrets I type
        </label>
        <table className="runner-env-table" aria-label={`Variables of ${environment.name}`}>
          <thead>
            <tr>
              <th scope="col">Variable</th>
              <th scope="col">Value</th>
              <th scope="col">Secret</th>
              <th scope="col">In open requests</th>
              {editable && (
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const label = row.name.trim() === '' ? `row ${String(index + 1)}` : row.name.trim();
              const used = usage.get(row.name.trim()) ?? 0;
              return (
                <tr key={row.id}>
                  <td>
                    <input
                      aria-label={`Name of ${label}`}
                      spellCheck={false}
                      readOnly={!editable}
                      value={row.name}
                      onChange={(event) => {
                        setRow(row.id, { name: event.target.value });
                      }}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Value of ${label}`}
                      type={row.secret && !showSecrets ? 'password' : 'text'}
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={!editable}
                      placeholder={
                        row.secret
                          ? row.stored
                            ? 'Stored on this machine; type to replace'
                            : 'Not set'
                          : ''
                      }
                      value={row.value}
                      onChange={(event) => {
                        setRow(row.id, { value: event.target.value, typed: true });
                      }}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${label} is a secret`}
                      disabled={!editable}
                      checked={row.secret}
                      onChange={(event) => {
                        setRow(row.id, { secret: event.target.checked });
                      }}
                    />
                  </td>
                  <td className="runner-env-used">{used}</td>
                  {editable && (
                    <td>
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        onClick={() => {
                          edit(rows.filter((item) => item.id !== row.id));
                        }}
                      >
                        Remove
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.some((row) => !row.secret && row.stored) && (
          <p className="runner-problem">
            A secret that is no longer marked secret is saved with the value typed here, and its
            stored value is dropped.
          </p>
        )}
        {problem !== null && (
          <p className="runner-problem" role="alert">
            {problem}
          </p>
        )}
        {editable && (
          <div className="runner-row-actions">
            <button
              type="button"
              onClick={() => {
                edit([...rows, newRow()]);
              }}
            >
              Add variable
            </button>
            <button
              type="button"
              onClick={() => {
                setPasting('');
              }}
            >
              Paste .env
            </button>
            {unset.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  edit(
                    mergeRows(
                      rows,
                      unset.map((name) => ({ name, value: '' })),
                    ),
                  );
                }}
              >
                Add the {unset.length} missing
              </button>
            )}
          </div>
        )}
        {pasting !== null && (
          <div className="runner-env-paste">
            <label>
              .env lines
              <textarea
                rows={6}
                spellCheck={false}
                placeholder={'baseUrl=http://localhost:4401\nlocale=ar-EG'}
                value={pasting}
                onChange={(event) => {
                  setPasting(event.target.value);
                }}
              />
            </label>
            <div className="runner-row-actions">
              <button
                type="button"
                onClick={() => {
                  setPasting(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const parsed = parseDotEnv(pasting);
                  edit(mergeRows(rows, parsed.variables));
                  setPasting(null);
                  setNote(
                    `Added ${String(parsed.variables.length)} from the .env lines${
                      parsed.skipped > 0
                        ? `; ${String(parsed.skipped)} lines were not NAME=value`
                        : ''
                    }. Save to keep them.`,
                  );
                }}
              >
                Add these
              </button>
            </div>
          </div>
        )}
        {props.saveDefaults !== undefined && !builtIn && (
          <EnvironmentDefaults
            key={`${environment.name}:${JSON.stringify([environment.headers, environment.auth])}`}
            environment={environment}
            canWrite={canWrite}
            save={props.saveDefaults}
          />
        )}
        {props.saveOverrides !== undefined && !dirty && (
          <MyValues
            key={`${environment.name}:${JSON.stringify(
              environment.variables.map(({ name, value, secret }) => [name, value, secret]),
            )}`}
            environment={environment}
            canWrite={canWrite}
            save={props.saveOverrides}
          />
        )}
        {unset.length > 0 && (
          <p className="runner-muted">
            Open requests use {unset.length === 1 ? 'a variable' : 'variables'} not set here:{' '}
            {unset.join(', ')}.
          </p>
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
      </div>
      <aside className="runner-aside" aria-label="About environments">
        <h3 className="runner-section">Secrets</h3>
        <p className="runner-muted">
          {props.secretsIn === 'keychain'
            ? 'A secret’s value is kept in this Mac’s keychain, never in the environment file,'
            : 'A secret’s value is kept in this backend’s .data folder, never in the environment file,'}{' '}
          and is masked on every screen. Export writes it as its {'{{name}}'}.
        </p>
        <h3 className="runner-section">Files</h3>
        <p className="runner-muted">
          Each environment is a file under environments/ in the backend’s folder, so it can be
          reviewed in git.
        </p>
      </aside>
      {naming !== null && (
        <NameDialog
          title={naming === 'new' ? 'New environment' : `Duplicate ${environment.name}`}
          suggested={naming === 'new' ? '' : `${environment.name} copy`}
          environments={environments}
          busy={busy}
          error={error}
          {...(naming === 'duplicate' && secrets > 0
            ? { hint: 'Secret values are not copied. Type them again in the new environment.' }
            : {})}
          onSave={(name) => {
            void create(name);
          }}
          onClose={() => {
            setNaming(null);
            setError(null);
          }}
        />
      )}
      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === 'delete' ? `Delete ${environment.name}?` : 'Discard your edits?'}
        description={
          pending?.kind === 'delete'
            ? `This removes environments/${environment.name}.json and its stored secrets.`
            : `The unsaved edits to ${environment.name} will be lost.`
        }
        confirmLabel={pending?.kind === 'delete' ? 'Delete' : 'Discard'}
        cancelLabel="Keep"
        danger
        onConfirm={() => {
          void confirm();
        }}
        onCancel={() => {
          setPending(null);
        }}
      />
    </section>
  );
}

function NameDialog(
  props: Readonly<{
    title: string;
    suggested: string;
    environments: readonly RunnerEnvironment[];
    busy: boolean;
    error: string | null;
    hint?: string;
    onSave: (name: string) => void;
    onClose: () => void;
  }>,
) {
  const [name, setName] = useState(props.suggested);
  const problem = environmentNameProblem(name, props.environments);
  return (
    <Modal title={props.title} onClose={props.onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (problem === null) props.onSave(name.trim());
        }}
      >
        <label>
          Environment name
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        <p className="runner-muted">Saved as environments/{name.trim()}.json.</p>
        {props.hint !== undefined && <p className="runner-muted">{props.hint}</p>}
        {problem !== null && name !== '' && (
          <p className="runner-muted" role="status">
            {problem}
          </p>
        )}
        {props.error !== null && <p role="alert">{props.error}</p>}
        <div className="actions">
          <button type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={problem !== null || props.busy}>
            {props.busy ? 'Saving…' : 'Create'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
