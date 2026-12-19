import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ExpectationReport } from '../api/admin-api.gen';
import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { ApiKeyInfo } from '../api/team';
import type { BackendStatus } from '../api/types';
import { BRAND } from '../brand';
import { ConfirmDialog } from '../components';
import { errorMessage } from '../lib/errors';
import { CopyButton } from '../ui/CopyButton';
import { ErrorNote } from '../ui/bits';

import { emptyExpectation, EXPECT_METHODS, expectationProblem, expectationsOf, needsCount, TIMES_LABELS, type ExpectationRow, type ExpectMethod, type Times } from './expectations';
import { SettingRow } from './parts';
import { Skeleton } from '../ui/Skeleton';

const timeOf = (iso: string): string => new Date(iso).toLocaleTimeString();

/** The expected requests: a table to fill in, a check against the request log, and the file for the CLI. */
function ExpectedRequests({ backend }: { backend: BackendStatus }) {
  const api = useApi();
  const [rows, setRows] = useState<ExpectationRow[]>(() => [emptyExpectation()]);
  const [since, setSince] = useState<string | null>(null);
  const [savedTo, setSavedTo] = useState<string | null>(null);
  const problem = expectationProblem(rows);
  const filled = rows.some((row) => row.path.trim() !== '');
  const change = (row: ExpectationRow, patch: Partial<ExpectationRow>) => {
    setRows((list) => list.map((item) => (item.key === row.key ? { ...item, ...patch } : item)));
  };
  const check = useMutation({
    mutationFn: () => adminSend<ExpectationReport>(api, backend.path, 'POST', '/requests/check', { expectations: expectationsOf(rows, since ?? undefined) }),
  });
  const save = useMutation({
    mutationFn: () => api.saveExport('expectations', 'json', `${JSON.stringify(expectationsOf(rows), null, 2)}\n`),
    onSuccess: (path) => {
      setSavedTo(path);
    },
  });
  const report = check.data;
  const running = backend.state === 'running';

  return (
    <>
      <SettingRow label="Expected requests" help="Did the app send these? A check reads the last 500 requests of this backend. A path can use :name for one part and a final * for the rest; a ?query part must match too.">
        <div className="settings-table-scroll" data-scroll-x><table className="settings-table" aria-label="Expected requests">
          <thead>
            <tr>
              <th scope="col">Method</th>
              <th scope="col">Path</th>
              <th scope="col">How many</th>
              <th scope="col">Body includes</th>
              <th scope="col">
                <span className="signal-sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const n = String(index + 1);
              return (
                <tr key={row.key}>
                  <td>
                    <select aria-label={`Method of expected request ${n}`} value={row.method} onChange={(event) => { change(row, { method: event.target.value as ExpectMethod }); }}>
                      {EXPECT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {method === '' ? 'Any' : method}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input aria-label={`Path of expected request ${n}`} placeholder="/v1/login" value={row.path} onChange={(event) => { change(row, { path: event.target.value }); }} />
                  </td>
                  <td>
                    <div className="settings-inline">
                      <select aria-label={`How many of expected request ${n}`} value={row.times} onChange={(event) => { change(row, { times: event.target.value as Times }); }}>
                        {(Object.keys(TIMES_LABELS) as Times[]).map((times) => (
                          <option key={times} value={times}>
                            {TIMES_LABELS[times]}
                          </option>
                        ))}
                      </select>
                      {needsCount(row.times) ? <input className="settings-number" inputMode="numeric" aria-label={`Count of expected request ${n}`} value={row.count} onChange={(event) => { change(row, { count: event.target.value }); }} /> : null}
                    </div>
                  </td>
                  <td>
                    <input aria-label={`Body of expected request ${n}`} placeholder='{"cartId": "c1"}' value={row.body} onChange={(event) => { change(row, { body: event.target.value }); }} />
                  </td>
                  <td>
                    <button type="button" className="ghost" aria-label={`Remove expected request ${n}`} onClick={() => { setRows((list) => list.filter((item) => item.key !== row.key)); }}>
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <div className="settings-actions">
          <button type="button" onClick={() => { setRows((list) => [...list, emptyExpectation()]); }}>
            + Add expectation
          </button>
        </div>
        {problem === null ? null : <p className="settings-problem">{problem}</p>}
        <div className="settings-actions">
          <button type="button" className="primary" disabled={!running || !filled || problem !== null || check.isPending} onClick={() => { check.mutate(); }}>
            Check requests
          </button>
          {since === null ? (
            <button type="button" onClick={() => { setSince(new Date().toISOString()); check.reset(); }}>
              Count from now
            </button>
          ) : (
            <button type="button" onClick={() => { setSince(null); check.reset(); }}>
              Count every logged request
            </button>
          )}
          <button type="button" disabled={!filled || problem !== null || save.isPending} onClick={() => { save.mutate(); }}>
            Save as file…
          </button>
        </div>
        <p className="settings-note">
          {running ? (since === null ? 'Every request in the log counts.' : `Only requests from ${timeOf(since)} on count.`) : `Start ${backend.name} to check its requests.`}
        </p>
        {savedTo === null ? null : (
          <p className="settings-note pass" role="status">
            Saved to {savedTo}.
          </p>
        )}
        <ErrorNote error={check.error === null ? (save.error === null ? null : errorMessage(save.error)) : errorMessage(check.error)} />
        {report === undefined ? null : (
          <div aria-label="Check result">
            <p className={report.ok ? 'settings-note pass' : 'settings-note fail'} role="status">
              {report.ok ? 'Every expected request was seen.' : `${String(report.results.filter((result) => !result.ok).length)} of ${String(report.results.length)} expected requests failed.`}
            </p>
            <div className="settings-table-scroll" data-scroll-x><table className="settings-table" aria-label="Results">
              <thead>
                <tr>
                  <th scope="col">Expected</th>
                  <th scope="col">Seen</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {report.results.map((result, index) => (
                  <tr key={`${result.name}:${String(index)}`}>
                    <td>{result.expected}</td>
                    <td>{result.found}</td>
                    <td className={result.ok ? 'pass' : 'fail'}>
                      {result.message}
                      {result.nearMisses.map((miss) => (
                        <div key={miss.id}>
                          <code>
                            {miss.method} {miss.url}
                          </code>
                          : {miss.reason}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}
      </SettingRow>
      <SettingRow label="Run from CI" help="Checks the requests this backend logged in .data/logs against a saved file. It exits with 1 when one fails.">
        <div className="settings-inline">
          <code className="settings-secret">{`${BRAND.packages.cliUsageName} expect ${backend.path} --file expectations.json`}</code>
          <CopyButton text={`${BRAND.packages.cliUsageName} expect ${backend.path} --file expectations.json`} />
        </div>
      </SettingRow>
    </>
  );
}

/** CI session keys on a team server: API keys with the `sessions` scope, which start a temporary copy of the backend per run. */
function CiSessionKeys({ backend, canEdit }: { backend: BackendStatus; canEdit: boolean }) {
  const team = useApi().team;
  const queryClient = useQueryClient();
  const queryKey = ['team', backend.path, 'keys'];
  const keys = useQuery({ queryKey, queryFn: () => (team === null ? Promise.resolve([]) : team.apiKeys(backend.path)), enabled: team !== null && canEdit });
  const [name, setName] = useState('');
  const [made, setMade] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiKeyInfo | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const create = useMutation({
    mutationFn: () => (team === null ? Promise.reject(new Error('CI session keys need a team server.')) : team.createApiKey(backend.path, { name: name.trim(), scope: 'sessions' })),
    onSuccess: async (result) => {
      setMade(result.key);
      setName('');
      await refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: (item: ApiKeyInfo) => (team === null ? Promise.resolve() : team.revokeApiKey(backend.path, item.id)),
    onSuccess: refresh,
  });
  const start = `curl -X POST -H "Authorization: Bearer $CI_KEY" ${window.location.origin}/b/${encodeURIComponent(backend.path)}/__sessions`;
  const list = (keys.data ?? []).filter((item) => item.scope === 'sessions' && item.revokedAt === null);

  return (
    <>
      <SettingRow label="CI session keys" help="Each CI run starts its own copy of this backend with the definition, data and media, never app users or secrets. A copy is reachable at /s/<id>/ for 30 minutes unless the run deletes it first.">
        {!canEdit ? (
          <p className="settings-note">Admins make and revoke CI session keys.</p>
        ) : (
          <>
            <ErrorNote error={keys.error ?? create.error ?? revoke.error} />
            {made === null ? null : (
              <div className="settings-subform" role="group" aria-label="New CI key">
                <p className="settings-note warn">Copy the key now. It is stored hashed and is shown only once.</p>
                <div className="settings-inline">
                  <code className="settings-secret">{made}</code>
                  <CopyButton text={made} />
                  <button type="button" onClick={() => { setMade(null); }}>
                    I copied it
                  </button>
                </div>
              </div>
            )}
            {keys.data === undefined ? (
              <Skeleton label="Reading the keys" />
            ) : list.length === 0 ? (
              <p className="settings-note">No CI session keys yet.</p>
            ) : (
              <div className="settings-table-scroll" data-scroll-x><table className="settings-table" aria-label="CI session keys">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Key</th>
                    <th scope="col">Last used</th>
                    <th scope="col">
                      <span className="signal-sr-only">Revoke</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>
                        <code>{item.prefix}…</code>
                      </td>
                      <td>{item.lastUsedAt === null ? 'Never' : new Date(item.lastUsedAt).toLocaleString()}</td>
                      <td>
                        <button type="button" className="ghost" aria-label={`Revoke ${item.name}`} onClick={() => { setRevoking(item); }}>
                          Revoke…
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            <form
              className="settings-inline"
              aria-label="New CI session key"
              onSubmit={(event) => {
                event.preventDefault();
                create.mutate();
              }}
            >
              <input aria-label="Key name" placeholder="github-actions" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); }} />
              <button type="submit" disabled={name.trim() === '' || create.isPending}>
                New CI key
              </button>
            </form>
          </>
        )}
      </SettingRow>
      <SettingRow label="Start a session" help="Send this from a CI run with a CI session key in CI_KEY. The response holds the copy's address. DELETE …/__sessions/<id> ends it early.">
        <div className="settings-inline">
          <code className="settings-secret">{start}</code>
          <CopyButton text={start} />
        </div>
      </SettingRow>
      <ConfirmDialog
        open={revoking !== null}
        title={`Revoke ${revoking?.name ?? 'this key'}?`}
        description="CI runs that use it can no longer start sessions. This cannot be undone."
        confirmLabel="Revoke"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setRevoking(null); }}
        onConfirm={() => {
          if (revoking !== null) revoke.mutate(revoking);
          setRevoking(null);
        }}
      />
    </>
  );
}

/**
 * Automated tests (S6): the expected requests a test run must see (`POST /requests/check`, read from the request
 * log), the request headers tests send, and on a team server the CI session keys. The `x-tempo-` header names are
 * frozen until the product name is final (T17.K0). Test mode for the whole backend is switched in Simulate.
 */
export function TestsSection({ backend, canEdit, onSimulate }: { backend: BackendStatus; canEdit: boolean; onSimulate: () => void }) {
  const team = useApi().team !== null;
  return (
    <div>
      <ExpectedRequests backend={backend} />
      <SettingRow label="Headers for tests" help="Send these with a request from a UI test or a CI run. They change that request only.">
        <dl className="settings-headers">
          <dt>x-tempo-test-mode: 1</dt>
          <dd>No delays, speed limits or timeouts, a fixed clock and seeded random values.</dd>
          <dt>x-tempo-test-delays: 1</dt>
          <dd>With test mode, keeps the configured delays.</dd>
          <dt>x-tempo-test-faults: 1</dt>
          <dd>With test mode, keeps the faults and limits.</dd>
          <dt>x-tempo-scenario: name</dt>
          <dd>Responds with that scenario of the endpoint.</dd>
        </dl>
      </SettingRow>
      <SettingRow label="Test mode for every request" help="The same as sending x-tempo-test-mode with each request.">
        <div>
          <button type="button" onClick={onSimulate}>
            Open Simulate
          </button>
        </div>
      </SettingRow>
      {team ? <CiSessionKeys backend={backend} canEdit={canEdit} /> : null}
    </div>
  );
}
