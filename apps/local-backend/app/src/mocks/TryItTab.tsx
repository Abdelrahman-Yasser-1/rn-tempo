import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { EndpointDef, HttpMethodName, HttpReply, RequestEntry, UsersPage } from '../api/types';
import { matchesShortcut } from '../commands/useShortcuts';
import { shortcutLabel } from '../commands/registry';
import { KeyValueTable, type KeyValueLabels } from '../components/KeyValueTable';
import { useToast } from '../components/Toast';
import { maskToken } from '../content/users';
import { markUsed } from '../guide/usage';
import { useAdminQuery } from '../hooks/lb';
import { METHODS } from '../lib/endpointForm';
import { errorMessage } from '../lib/errors';
import { formatBytes } from '../lib/format';
import { JsonEditor } from '../ui/JsonEditor';
import { SIDE_BY_SIDE, useWidth } from '../ui/useWidth';
import { newKey } from './responses';
import { useRequestRules } from './useRequestRules';
import { statusTone } from './routes';
import {
  buildRequest,
  byteSize,
  curlOf,
  draftFor,
  forRoute,
  MATCHED_WHY,
  prettyText,
  scenarioFromResponse,
  sentEntry,
  suggestedName,
  withScenario,
  type BuiltRequest,
  type TryDraft,
} from './tryIt';

const SEND = { key: 'Enter' } as const;
/** How often the recent requests are read again, in milliseconds. */
const RECENT_EVERY = 4000;
/** How many recent requests from the app are shown. */
const RECENT_SHOWN = 5;

const labels = (what: string): KeyValueLabels => ({
  table: what,
  enabled: `Send ${what === 'Query params' ? 'query param' : 'header'}`,
  key: `${what === 'Query params' ? 'Query param' : 'Header'} name`,
  value: `${what === 'Query params' ? 'Query param' : 'Header'} value`,
  description: 'Note',
  add: what === 'Query params' ? '+ Add query param' : '+ Add header',
  rowMenu: `${what === 'Query params' ? 'Query param' : 'Header'} actions`,
  delete: 'Remove',
  bulk: 'Bulk edit',
  bulkInput: `${what} as text`,
});
const emptyRow = () => ({ id: newKey('try'), enabled: true, key: '', value: '', description: '' });

const SENDABLE_WORDS = 'Accept, Authorization, Content-Type and X-Tempo-Scenario';

interface Issued {
  userId: string;
  username: string;
  token: string;
  at: Date;
}

interface Sent {
  built: BuiltRequest;
  reply: HttpReply;
  /** The engine's log entry for this request, when it was found. */
  entry: RequestEntry | undefined;
}

const clock = (date: Date): string => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export interface TryItTabProps {
  backend: string;
  endpoint: EndpointDef;
  /** The backend's address as the app reaches it, before the base path (`https://localhost:8443`). */
  origin: string;
  basePath: string | undefined;
  canWrite: boolean;
  /** Sends once, as soon as the tab shows (the route menu's Send). */
  sendOnOpen?: boolean;
  onSaved: () => Promise<void>;
  onOpenResponses: () => void;
}

/**
 * Try it (E4): the request from the Request tab, editable, beside the response. The engine sends it, not the window, so
 * Act as can sign it in as an app user. The response shows which scenario answered and why, and can be copied as cURL or
 * saved as a scenario of the route. The requests your app sent to this route are listed below it.
 */
export function TryItTab({ backend, endpoint, origin, basePath, canWrite, sendOnOpen = false, onSaved, onOpenResponses }: TryItTabProps) {
  const api = useApi();
  const { addToast } = useToast();
  const id = useId();
  const [root, width] = useWidth();
  /** Which half shows when the pane is too narrow for both (UX-3). */
  const [view, setView] = useState<'request' | 'response'>('request');
  const [draft, setDraft] = useState<TryDraft>(() => draftFor(endpoint, basePath));
  const [issued, setIssued] = useState<Issued | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const [showHeaders, setShowHeaders] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const [recent, setRecent] = useState<RequestEntry[]>([]);
  const [logError, setLogError] = useState<string | null>(null);
  /** The newest id read from the engine's request log, so each read asks only for what is new. */
  const lastId = useRef(0);
  /** The log ids of the requests Try it sent, so they are not listed as the app's. */
  const [ownIds, setOwnIds] = useState<ReadonlySet<number>>(new Set());
  const users = useAdminQuery<UsersPage>(backend, '/users?limit=100');
  const builtin = useRequestRules(backend, endpoint);
  const route = `${endpoint.method} ${endpoint.path}`;

  // A built-in route's example body fills an empty body once the engine has published it (M8).
  const example = builtin?.example === undefined ? null : JSON.stringify(builtin.example, null, 2);
  const [filled, setFilled] = useState<string | null>(null);
  if (example !== null && filled !== example) {
    setFilled(example);
    if (draft.method !== 'GET' && draft.body.trim() === '') setDraft({ ...draft, body: example });
  }

  const set = (patch: Partial<TryDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  // The engine keeps its last 500 requests; this reads the new ones every few seconds and keeps those of this route.
  const readLog = useCallback(async (after: number): Promise<RequestEntry[]> => {
    const fresh = await adminGet<RequestEntry[]>(api, backend, `/requests?after=${String(after)}`);
    for (const entry of fresh) lastId.current = Math.max(lastId.current, entry.id);
    const matches = forRoute(endpoint, basePath);
    const mine = fresh.filter(matches);
    if (mine.length > 0)
      setRecent((current) => {
        const known = new Set(current.map((entry) => entry.id));
        return [...current, ...mine.filter((entry) => !known.has(entry.id))].slice(-100);
      });
    setLogError(null);
    return fresh;
  }, [api, backend, endpoint, basePath]);
  useEffect(() => {
    let stopped = false;
    const tick = () => {
      readLog(lastId.current).catch((failure: unknown) => {
        if (!stopped) setLogError(errorMessage(failure));
      });
    };
    tick();
    const timer = setInterval(tick, RECENT_EVERY);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [readLog]);

  const actAs = useMutation({
    mutationFn: async (user: { id: string; username: string }) => {
      const answer = await adminSend<{ accessToken: string }>(api, backend, 'POST', `/users/${encodeURIComponent(user.id)}/token`);
      return { userId: user.id, username: user.username, token: answer.accessToken, at: new Date() };
    },
    onSuccess: setIssued,
  });

  const send = useMutation({
    mutationFn: async (built: BuiltRequest): Promise<Sent> => {
      const after = lastId.current;
      const reply = await api.tryIt(backend, built.request);
      let entry: RequestEntry | undefined;
      try {
        entry = sentEntry(await readLog(after), after, built.request.method, built.path);
      } catch {
        entry = undefined;
      }
      return { built, reply, entry };
    },
    onSuccess: (value) => {
      const found = value.entry;
      if (found !== undefined) setOwnIds((current) => new Set([...current, found.id]));
      setSent(value);
      setNaming(null);
    },
  });
  const sendNow = () => {
    if (!send.isPending) send.mutate(buildRequest(draft, issued?.token ?? null));
  };
  // A Send from the route menu sends the request as it first shows, once.
  const mutateSend = send.mutate;
  const sentOnOpen = useRef(false);
  useEffect(() => {
    if (!sendOnOpen || sentOnOpen.current) return;
    sentOnOpen.current = true;
    mutateSend(buildRequest(draft, null));
  }, [sendOnOpen, mutateSend, draft]);

  const save = useMutation({
    mutationFn: async (name: string) => {
      if (sent === null) throw new Error('Send the request first.');
      const made = scenarioFromResponse(sent.reply, sent.entry, name, Object.keys(endpoint.scenarios ?? {}));
      if ('error' in made) throw new Error(made.error);
      await adminSend(api, backend, 'PUT', `/endpoints/${encodeURIComponent(endpoint.id)}`, withScenario(endpoint, name, made.scenario));
      return name.trim();
    },
    onSuccess: async (name) => {
      markUsed('save-as-scenario');
      setNaming(null);
      await onSaved();
      addToast({ message: `Saved the scenario "${name}" on ${route}.` });
    },
  });

  const copy = (text: string, done: string) => {
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => {
        addToast({ message: done });
      })
      .catch((failure: unknown) => {
        addToast({ message: errorMessage(failure), tone: 'error' });
      });
  };

  const onKey = (event: KeyboardEvent) => {
    if (!matchesShortcut(event.nativeEvent, SEND)) return;
    event.preventDefault();
    event.stopPropagation();
    submit();
  };
  /** Sends, and in a narrow pane shows the Response tab, where the answer lands (UX-3). */
  const submit = () => {
    setView('response');
    sendNow();
  };
  const stacked = width !== null && width < SIDE_BY_SIDE;
  const showRequest = !stacked || view === 'request';
  const showResponse = !stacked || view === 'response';

  const built = buildRequest(draft, issued?.token ?? null);
  const userList = users.data?.users ?? [];
  const appRequests = recent
    .filter((entry) => !ownIds.has(entry.id))
    .slice(-RECENT_SHOWN)
    .reverse();
  const reply = sent?.reply ?? null;
  const entry = sent?.entry;
  const resHeaders = Object.entries(entry?.res.headers ?? {});

  return (
    <div className="mocks-try" data-stacked={stacked} ref={root} onKeyDownCapture={onKey}>
      <form
        className="mocks-try-col"
        aria-label="Request"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="mocks-try-line">
          <select
            aria-label="Method"
            className="mocks-try-method"
            value={draft.method}
            onChange={(event) => {
              set({ method: event.target.value as HttpMethodName });
            }}
          >
            {METHODS.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </select>
          <div className="mocks-urlbar" role="group" aria-label="URL">
            <span className="mocks-try-base" title="The backend's address">
              {origin.replace(/\/+$/, '')}
            </span>
            <input
              aria-label="Path"
              spellCheck={false}
              autoComplete="off"
              value={draft.path}
              onChange={(event) => {
                set({ path: event.target.value });
              }}
            />
          </div>
          <button type="submit" className="primary" disabled={send.isPending} aria-keyshortcuts="Meta+Enter Control+Enter">
            {send.isPending ? 'Sending…' : 'Send'} <kbd aria-hidden="true">{shortcutLabel(SEND)}</kbd>
          </button>
        </div>
        {stacked ? (
          <div className="mocks-try-views" role="tablist" aria-label="Try it views">
            {(['request', 'response'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={view === value}
                aria-controls={`${id}-${value}`}
                onClick={() => {
                  setView(value);
                }}
              >
                {value === 'request' ? 'Request' : 'Response'}
              </button>
            ))}
          </div>
        ) : null}
        <div className="mocks-try-details" id={`${id}-request`} hidden={!showRequest}>

        <div className="mocks-try-act">
          <label className="mocks-label" htmlFor={`${id}-as`}>
            Act as
          </label>
          <select
            id={`${id}-as`}
            value={issued?.userId ?? ''}
            disabled={!canWrite || actAs.isPending}
            onChange={(event) => {
              const chosen = userList.find((user) => String(user.id) === event.target.value);
              actAs.reset();
              if (chosen === undefined) setIssued(null);
              else actAs.mutate({ id: String(chosen.id), username: chosen.username });
            }}
          >
            <option value="">Nobody</option>
            {userList.map((user) => (
              <option key={user.id} value={String(user.id)} disabled={user.disabled}>
                {user.disabled ? `${user.username} (disabled)` : user.username}
              </option>
            ))}
          </select>
          <span className="mocks-muted" role="status">
            {actAs.isPending
              ? 'Issuing a token…'
              : issued !== null
                ? `Token issued for ${issued.username} at ${clock(issued.at)}`
                : !canWrite
                  ? 'Issuing a token needs the editor role.'
                  : endpoint.auth === 'bearer'
                    ? 'This route needs sign-in: pick an app user.'
                    : users.data !== undefined && userList.length === 0
                      ? 'No app users yet: add them in Data, Users.'
                      : ''}
          </span>
        </div>
        {actAs.error === null ? null : <p className="mocks-error" role="alert">No token was issued: {errorMessage(actAs.error)}</p>}

        <h3 className="mocks-label">Query params</h3>
        <KeyValueTable
          rows={draft.query}
          onChange={(rows) => {
            set({ query: [...rows] });
          }}
          createRow={emptyRow}
          labels={labels('Query params')}
        />

        <h3 className="mocks-label">Headers</h3>
        {issued === null ? null : (
          <table className="mocks-table" aria-label="Signed-in header">
            <tbody>
              <tr className="inherit">
                <td className="k">
                  Authorization <span className="mocks-badge">Act as</span>
                </td>
                <td className="v">Bearer {maskToken(issued.token)}</td>
              </tr>
            </tbody>
          </table>
        )}
        <KeyValueTable
          rows={draft.headers}
          onChange={(rows) => {
            set({ headers: [...rows] });
          }}
          createRow={emptyRow}
          labels={labels('Headers')}
        />
        {built.leftOut.length === 0 ? null : (
          <p className="mocks-muted">
            Try it sends only {SENDABLE_WORDS}, so {built.leftOut.join(', ')} {built.leftOut.length === 1 ? 'is' : 'are'} left out. Copy as cURL keeps
            every header.
          </p>
        )}

        {draft.method === 'GET' ? null : (
          <>
            <h3 className="mocks-label">Body</h3>
            <div className="mocks-editor">
              <JsonEditor
                label="Request body"
                value={draft.body}
                onChange={(value) => {
                  set({ body: value });
                }}
                schema={endpoint.type === 'static' ? endpoint.request?.body : builtin?.schema}
                height={150}
              />
            </div>
          </>
        )}
        </div>
      </form>

      <section className="mocks-try-col" aria-label="Response" id={`${id}-response`} hidden={!showResponse}>
        {send.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(send.error)}</p>}
        {reply === null || sent === null ? (
          send.isPending || send.error !== null ? null : (
            <p className="mocks-muted">Press Send or {shortcutLabel(SEND)} to send this request to your running backend, the way the app would.</p>
          )
        ) : (
          <>
            <div className="mocks-try-line">
              <span className={`mocks-status ${statusTone(reply.status)}`}>
                <span className="signal-sr-only">Status </span>
                {reply.status}
              </span>
              <span className="mocks-mono mocks-muted">
                {reply.ms} ms · {formatBytes(byteSize(reply.body))}
              </span>
              <span className="mocks-try-actions">
                <button type="button" className="ghost" onClick={() => { copy(curlOf(sent.built, origin), 'Copied the cURL command.'); }}>
                  Copy as cURL
                </button>
                <button type="button" className="ghost" onClick={() => { copy(prettyText(reply.body), 'Copied the response body.'); }}>
                  Copy body
                </button>
                {canWrite ? (
                  <button
                    type="button"
                    aria-expanded={naming !== null}
                    onClick={() => {
                      save.reset();
                      setNaming(naming === null ? suggestedName(reply.status, entry, Object.keys(endpoint.scenarios ?? {})) : null);
                    }}
                  >
                    Save as scenario
                  </button>
                ) : null}
              </span>
            </div>
            {naming === null ? null : (
              <form
                className="mocks-try-save"
                aria-label="Save as scenario"
                onSubmit={(event) => {
                  event.preventDefault();
                  save.mutate(naming);
                }}
              >
                <label className="mocks-field grow">
                  <span className="mocks-muted">Scenario name</span>
                  <input
                    value={naming}
                    autoFocus
                    onChange={(event) => {
                      setNaming(event.target.value);
                    }}
                  />
                </label>
                <button type="button" onClick={() => { setNaming(null); }}>
                  Cancel
                </button>
                <button type="submit" className="primary" disabled={save.isPending}>
                  {save.isPending ? 'Saving…' : 'Save'}
                </button>
                <p className="mocks-muted">
                  Saves this status, body{Object.keys(entry?.res.headers ?? {}).length > 0 ? ' and headers' : ''} as a new scenario of {route}. Pick it in Responses
                  to send it.
                </p>
                {save.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(save.error)}</p>}
              </form>
            )}
            {entry === undefined ? (
              <p className="mocks-muted">The engine's request log has no record of this request, so the scenario and the response headers are not shown.</p>
            ) : (
              <p className="mocks-try-banner">
                {entry.matchedBy === undefined ? (
                  <span>No route of this backend matched {sent.built.request.method} {sent.built.path}.</span>
                ) : (
                  <span>
                    Answered by <b>{entry.scenario === undefined || entry.matchedBy === 'normal' ? 'the normal response' : entry.scenario}</b> · matched by{' '}
                    <b>{entry.matchedBy}</b>: {MATCHED_WHY[entry.matchedBy]}.
                  </span>
                )}
                {entry.matchedBy !== undefined && entry.matchedBy !== 'normal' && entry.scenario !== undefined ? (
                  <button type="button" className="mocks-link" onClick={onOpenResponses}>
                    Open Responses
                  </button>
                ) : null}
              </p>
            )}
            {entry === undefined ? null : (
              <div className="mocks-try-line">
                <h3 className="mocks-label">Headers · {resHeaders.length}</h3>
                <button
                  type="button"
                  className="mocks-link"
                  aria-expanded={showHeaders}
                  aria-label={showHeaders ? 'Hide response headers' : 'Show response headers'}
                  onClick={() => { setShowHeaders(!showHeaders); }}
                >
                  {showHeaders ? 'Hide' : 'Show'}
                </button>
              </div>
            )}
            {showHeaders && entry !== undefined ? (
              <table className="mocks-table" aria-label="Response headers">
                <tbody>
                  {resHeaders.map(([name, value]) => (
                    <tr key={name}>
                      <td className="k">{name}</td>
                      <td className="v">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <h3 className="mocks-label">Body</h3>
            {reply.body === '' ? <p className="mocks-muted">No body.</p> : <pre className="mocks-preview mocks-try-body" aria-label="Response body">{prettyText(reply.body)}</pre>}
          </>
        )}

        <h3 className="mocks-label">Recent from your app</h3>
        {logError !== null ? (
          <p className="mocks-muted">The request log could not be read: {logError}</p>
        ) : appRequests.length === 0 ? (
          <p className="mocks-muted">Your app has not called this route since the backend started.</p>
        ) : (
          <table className="mocks-table" aria-label="Recent from your app">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Path</th>
                <th scope="col">Status</th>
                <th scope="col">Took</th>
              </tr>
            </thead>
            <tbody>
              {appRequests.map((item) => (
                <tr key={item.id}>
                  <td className="v">
                    <time dateTime={new Date(item.at).toISOString()}>{clock(new Date(item.at))}</time>
                  </td>
                  <td className="v">{item.url}</td>
                  <td>
                    <span className={`mocks-status ${statusTone(item.status)}`}>{item.status === 0 ? 'closed' : item.status}</span>
                  </td>
                  <td className="v">{item.ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
