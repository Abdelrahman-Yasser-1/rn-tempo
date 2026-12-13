import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';

import type { RunnerGraphqlSchema, RunnerRequest } from '../api/admin-api.gen';
import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { EndpointDef, HttpReply, UsersPage } from '../api/types';
import { shortcutLabel } from '../commands/registry';
import { matchesShortcut } from '../commands/useShortcuts';
import { useAdminQuery } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { formatBytes } from '../lib/format';
import { graphqlBody, liveAddress, prettyJson } from './kinds';
import { LiveClients, liveSummary, MessageLog, useLive } from './LiveView';
import { statusTone } from './routes';
import { byteSize, mountPath } from './tryIt';

const RUN = { key: 'Enter' } as const;
const SAMPLE = '{\n  __typename\n}';
const KINDS = ['query', 'mutation', 'subscription'] as const;

/** The SDL written in backend.json, shown until the schema is read from the running route. */
const writtenSdl = (endpoint: EndpointDef): string | null =>
  endpoint.type === 'graphql' && endpoint.schema?.source === 'sdl' && typeof endpoint.schema.sdl === 'string' && endpoint.schema.sdl.trim() !== '' ? endpoint.schema.sdl : null;

export interface GraphqlViewProps {
  backend: string;
  endpoint: EndpointDef;
  /** The route's address, which the engine reads the schema from. */
  url: string;
  basePath: string | undefined;
  canWrite: boolean;
}

/**
 * A GraphQL route (E7, like R7): its schema and operations beside an operation with variables and its result, run by the
 * engine against the running backend, optionally signed in as an app user. Subscriptions need a WebSocket client, so
 * they are not run here; the clients subscribed and what they were sent are listed below.
 */
export function GraphqlView({ backend, endpoint, url, basePath, canWrite }: GraphqlViewProps) {
  const api = useApi();
  const id = useId();
  const [query, setQuery] = useState(SAMPLE);
  const [variables, setVariables] = useState('');
  const [operationName, setOperationName] = useState('');
  const [actingAs, setActingAs] = useState('');
  const [token, setToken] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<HttpReply | null>(null);
  const users = useAdminQuery<UsersPage>(backend, '/users?limit=100');
  const live = useLive(backend, endpoint);
  const userList = users.data?.users ?? [];

  const signIn = useMutation({
    mutationFn: async (userId: string) =>
      userId === '' ? '' : (await adminSend<{ accessToken: string }>(api, backend, 'POST', `/users/${encodeURIComponent(userId)}/token`)).accessToken,
    onSuccess: setToken,
  });
  const run = useMutation({
    mutationFn: (body: string) => {
      const headers: [string, string][] = [['content-type', 'application/json']];
      if (token.trim() !== '') headers.push(['authorization', `Bearer ${token.trim()}`]);
      return api.tryIt(backend, { method: 'POST', path: mountPath(basePath, endpoint.path), headers, body });
    },
    onSuccess: setResult,
  });
  const runNow = () => {
    if (run.isPending) return;
    const made = graphqlBody(query, variables, operationName);
    if (!made.ok) {
      setProblem(made.message);
      return;
    }
    setProblem(null);
    run.mutate(made.body);
  };
  const onKey = (event: KeyboardEvent) => {
    if (!matchesShortcut(event.nativeEvent, RUN)) return;
    event.preventDefault();
    event.stopPropagation();
    runNow();
  };

  // The engine sends the introspection query to the route, with the sign-in token when there is one.
  const schema = useMutation({
    mutationFn: (bearer: string) => {
      const request: RunnerRequest = {
        method: 'POST',
        url,
        headers: bearer.trim() === '' ? [] : [{ name: 'Authorization', value: `Bearer ${bearer.trim()}` }],
      };
      return adminSend<RunnerGraphqlSchema>(api, backend, 'POST', '/runner/graphql-schema', { request });
    },
  });
  const loadSchema = schema.mutate;
  useEffect(() => {
    if (canWrite) loadSchema('');
  }, [canWrite, loadSchema]);
  const loaded = schema.data;
  const written = writtenSdl(endpoint);
  const operations = loaded === undefined ? [] : KINDS.flatMap((kind) => loaded.operations[kind].map((name) => ({ kind, name })));

  return (
    <div className="mocks-view">
      <div className="mocks-graphql">
        <aside className="mocks-try-col" aria-label="Schema">
          <div className="mocks-row-line mocks-live-head">
            <h3 className="mocks-label">Schema</h3>
            {loaded === undefined ? null : <span className="mocks-chip healthy">{loaded.typeCount} types</span>}
            {canWrite ? (
              <button
                type="button"
                className="mocks-link"
                disabled={schema.isPending}
                onClick={() => {
                  schema.mutate(token);
                }}
              >
                {schema.isPending ? 'Loading…' : loaded === undefined ? 'Load schema' : 'Reload'}
              </button>
            ) : null}
          </div>
          {schema.error === null ? null : <p className="mocks-error" role="alert">The schema could not be read: {errorMessage(schema.error)}</p>}
          {!canWrite ? <p className="mocks-muted">Reading the schema from the running route needs the editor role.</p> : null}
          {operations.length === 0 ? null : (
            <ul className="mocks-operations" aria-label="Operations">
              {operations.map((item) => (
                <li key={`${item.kind}:${item.name}`}>
                  <span className="mocks-mono">{item.name}</span>
                  <span className="mocks-muted">{item.kind}</span>
                </li>
              ))}
            </ul>
          )}
          {loaded !== undefined ? (
            <pre className="mocks-preview mocks-try-body" aria-label="Schema definition">
              {loaded.sdl}
            </pre>
          ) : written !== null ? (
            <>
              <p className="mocks-muted">As written in backend.json:</p>
              <pre className="mocks-preview mocks-try-body" aria-label="Schema definition">
                {written}
              </pre>
            </>
          ) : schema.isPending || canWrite ? null : (
            <p className="mocks-muted">The schema is made from the collections this route serves.</p>
          )}
        </aside>

        <div className="mocks-try-col">
          <form
            className="mocks-try-col"
            aria-label="GraphQL operation"
            onKeyDownCapture={onKey}
            onSubmit={(event) => {
              event.preventDefault();
              runNow();
            }}
          >
            <div className="mocks-row-line mocks-live-head">
              <label className="mocks-label" htmlFor={`${id}-query`}>
                Operation
              </label>
              <button type="submit" className="primary mocks-live-go" disabled={run.isPending} aria-keyshortcuts="Meta+Enter Control+Enter">
                {run.isPending ? 'Running…' : 'Run'} <kbd aria-hidden="true">{shortcutLabel(RUN)}</kbd>
              </button>
            </div>
            <textarea
              id={`${id}-query`}
              className="mocks-code"
              rows={8}
              spellCheck={false}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
            <div className="mocks-graphql-pair">
              <label className="mocks-field grow">
                <span className="mocks-muted">Variables (JSON, optional)</span>
                <textarea
                  className="mocks-code"
                  rows={3}
                  spellCheck={false}
                  value={variables}
                  onChange={(event) => {
                    setVariables(event.target.value);
                  }}
                />
              </label>
              <label className="mocks-field">
                <span className="mocks-muted">Operation name (optional)</span>
                <input
                  value={operationName}
                  onChange={(event) => {
                    setOperationName(event.target.value);
                  }}
                />
              </label>
            </div>
            <div className="mocks-try-act">
              <label className="mocks-label" htmlFor={`${id}-as`}>
                Act as
              </label>
              <select
                id={`${id}-as`}
                value={actingAs}
                disabled={!canWrite || signIn.isPending}
                onChange={(event) => {
                  setActingAs(event.target.value);
                  signIn.mutate(event.target.value);
                }}
              >
                <option value="">Nobody</option>
                {userList.map((user) => (
                  <option key={user.id} value={String(user.id)} disabled={user.disabled}>
                    {user.disabled ? `${user.username} (disabled)` : user.username}
                  </option>
                ))}
              </select>
              <label className="mocks-field grow">
                <span className="signal-sr-only">Bearer token</span>
                <input
                  value={token}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Bearer token (optional)"
                  onChange={(event) => {
                    setToken(event.target.value);
                  }}
                />
              </label>
            </div>
            {!canWrite ? <p className="mocks-muted">Issuing a token for an app user needs the editor role; you can paste one.</p> : null}
            {signIn.error === null ? null : <p className="mocks-error" role="alert">No token was issued: {errorMessage(signIn.error)}</p>}
            {problem === null ? null : <p className="mocks-error" role="alert">{problem}</p>}
          </form>

          <section className="mocks-try-col" aria-label="Result">
            <h3 className="mocks-label">Result</h3>
            {run.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(run.error)}</p>}
            {result === null ? (
              run.isPending || run.error !== null ? null : (
                <p className="mocks-muted">Press Run or {shortcutLabel(RUN)} to run the operation against your running backend. Subscriptions need a WebSocket client.</p>
              )
            ) : (
              <>
                <div className="mocks-try-line">
                  <span className={`mocks-status ${statusTone(result.status)}`}>
                    <span className="signal-sr-only">Status </span>
                    {result.status}
                  </span>
                  <span className="mocks-mono mocks-muted">
                    {result.ms} ms · {formatBytes(byteSize(result.body))}
                  </span>
                </div>
                <pre className="mocks-preview mocks-try-body" aria-label="Response body">
                  {prettyJson(result.body)}
                </pre>
              </>
            )}
          </section>
        </div>
      </div>

      <section className="mocks-live" aria-label="Subscriptions">
        <div className="mocks-try-col">
          <p className="mocks-muted" role="status">
            Subscriptions · {liveSummary(live.clients.length, live.messages.length)}
          </p>
          {live.error === null ? null : <p className="mocks-error" role="alert">{live.error}</p>}
          <LiveClients backend={backend} base={live.base} clients={live.clients} address={liveAddress(url, 'websocket')} canWrite={canWrite} />
        </div>
        <div className="mocks-try-col">
          <MessageLog messages={live.messages} clients={live.clients} />
        </div>
      </section>
    </div>
  );
}
