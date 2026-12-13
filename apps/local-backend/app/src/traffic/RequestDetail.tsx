import { useQueryClient } from '@tanstack/react-query';
import { useState, type KeyboardEvent, type ReactNode } from 'react';

import type { RunnerHeader, RunnerSavedScenario } from '../api/admin-api.gen';
import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { RequestEntry } from '../api/types';
import { shortcutLabel } from '../commands/registry';
import { keys } from '../hooks/lb';
import { useRole } from '../hooks/team';
import { SaveMockDialog } from '../requests/SaveMockDialog';
import {
  headerList,
  holdsHidden,
  matchedLine,
  prettyBody,
  replayOf,
  runnerRequestOf,
  scenarioBlock,
  scenarioRequest,
  suggestedScenario,
} from './detail';
import { openInRequests } from './openInRequests';
import { servedBy, SOURCE_NAMES } from './traffic';

type View = 'request' | 'response' | 'checks' | 'timing';
const VIEWS: readonly View[] = ['request', 'response', 'checks', 'timing'];
const VIEW_NAMES: Record<View, string> = { request: 'Request', response: 'Response', checks: 'Checks', timing: 'Timing' };
export const REPLAY_SHORTCUT = { key: 'r' } as const;

function Headers({ label, headers }: Readonly<{ label: string; headers: readonly RunnerHeader[] | null }>) {
  const [open, setOpen] = useState(false);
  if (headers === null) return <p className="traffic-muted">The log has no headers for this response.</p>;
  return (
    <div className="traffic-fold">
      <div className="traffic-fold-head">
        <span className="traffic-label">Headers · {headers.length}</span>
        {headers.length === 0 ? null : (
          <button
            type="button"
            className="link"
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {open ? (
        <table className="traffic-kv-table" aria-label={label}>
          <tbody>
            {headers.map((header, index) => (
              <tr key={`${header.name}-${String(index)}`}>
                <th scope="row">{header.name}</th>
                <td>{header.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

function Body({ label, value, truncated }: Readonly<{ label: string; value: unknown; truncated: boolean }>) {
  const text = prettyBody(value);
  return (
    <div>
      <span className="traffic-label">Body</span>
      {text === null ? (
        <p className="traffic-muted">No body.</p>
      ) : (
        <pre aria-label={label} tabIndex={0}>
          {text}
          {truncated ? '\n… the log kept only the start of this body.' : ''}
        </pre>
      )}
    </div>
  );
}

function Row({ name, children }: Readonly<{ name: string; children: ReactNode }>) {
  return (
    <div className="traffic-kv">
      <span>{name}</span>
      <span>{children}</span>
    </div>
  );
}

function Checks({ entry }: Readonly<{ entry: RequestEntry }>) {
  if (entry.missingHeaders === undefined && entry.requestIssues === undefined)
    return (
      <p className="traffic-muted">
        No problems found: the request had the headers its endpoint requires and fit the API spec, where the endpoint has one.
      </p>
    );
  return (
    <>
      {entry.missingHeaders === undefined ? null : (
        <p className="traffic-banner warn">Missing required headers: {entry.missingHeaders.join(', ')}.</p>
      )}
      {entry.requestIssues === undefined ? null : (
        <section aria-label="Breaks the API spec">
          <span className="traffic-label">Breaks the API spec</span>
          <ul>
            {entry.requestIssues.map((issue) => (
              <li key={issue.path}>
                <code>{issue.path}</code>: {issue.message}
              </li>
            ))}
          </ul>
          <p className="traffic-muted">
            The endpoint sent its response anyway. Set invalidRequests to reject in backend.json to send 400 instead.
          </p>
        </section>
      )}
    </>
  );
}

function Timing({ entry }: Readonly<{ entry: RequestEntry }>) {
  const network = entry.network;
  return (
    <div>
      <Row name="Took">{entry.ms} ms</Row>
      <Row name="Received">{new Date(entry.at).toLocaleTimeString()}</Row>
      {network?.delayMs === undefined ? null : (
        <Row name={network.timedOut === true ? 'Held' : 'Delay'}>
          {network.delayMs} ms{network.delaySource === undefined ? '' : ` from the ${network.delaySource} setting`}
          {network.timedOut === true ? ', then the connection was closed' : ''}
        </Row>
      )}
      {network?.downloadKbps === undefined ? null : <Row name="Download">{network.downloadKbps} kbps</Row>}
      {network?.uploadKbps === undefined ? null : <Row name="Upload">{network.uploadKbps} kbps</Row>}
      {network?.testMode === true ? <p className="traffic-muted">Test mode was on: no delay or throttling.</p> : null}
    </div>
  );
}

export type RequestDetailProps = Readonly<{
  backend: string;
  entry: RequestEntry;
  onClose: () => void;
  /** Sends the request again through the backend. */
  onReplay: () => void;
  replaying: boolean;
  /** Goes to the Requests place once the request is open there. Absent where Requests cannot be opened. */
  onOpenRequests?: () => void;
}>;

/**
 * The request beside the list (T2): why this response was sent, the request and the response with their headers and
 * bodies, any checks it broke and its timing, with Replay, Save as scenario and Open in Requests.
 */
export function RequestDetail({ backend, entry, onClose, onReplay, replaying, onOpenRequests }: RequestDetailProps) {
  const api = useApi();
  const queries = useQueryClient();
  const canWrite = atLeast(useRole(), 'editor');
  const [view, setView] = useState<View>('request');
  const [saving, setSaving] = useState(false);
  const replay = replayOf(entry);
  const runnerRequest = runnerRequestOf(entry);
  const offerSave = canWrite && servedBy(entry) === 'mock' && entry.matchedBy !== undefined && entry.method.toUpperCase() !== 'WS';
  const block = scenarioBlock(entry);
  const checks = (entry.missingHeaders === undefined ? 0 : 1) + (entry.requestIssues?.length ?? 0);

  const save = async (name: string, replace: boolean): Promise<RunnerSavedScenario> => {
    const saved = await adminSend<RunnerSavedScenario>(api, backend, 'POST', '/runner/save-scenario', scenarioRequest(entry, name, replace));
    void queries.invalidateQueries({ queryKey: keys.of(backend) });
    return saved;
  };
  const step = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    event.stopPropagation();
    const next = VIEWS[(VIEWS.indexOf(view) + (event.key === 'ArrowRight' ? 1 : VIEWS.length - 1)) % VIEWS.length] ?? 'request';
    setView(next);
    document.getElementById(`traffic-view-${next}`)?.focus();
  };

  return (
    <aside className="traffic-detail" aria-label="Request detail">
      <div className="traffic-detail-head">
        <h3>
          <span className={`traffic-method ${entry.method.toLowerCase()}`}>{entry.method}</span>{' '}
          <span className="traffic-mono">{entry.url}</span>
          {entry.operation === undefined ? null : <span className="traffic-muted"> {entry.operation}</span>}{' '}
          <span className="traffic-mono traffic-muted">{entry.status === 0 ? 'closed' : entry.status}</span>
        </h3>
        <button type="button" className="ghost" onClick={onClose} aria-label="Close detail">
          ×
        </button>
      </div>
      <p className="traffic-banner info">{matchedLine(entry)}</p>
      <div className="traffic-views" role="tablist" aria-label="Request detail views" onKeyDown={step}>
        {VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            id={`traffic-view-${item}`}
            aria-selected={view === item}
            aria-controls="traffic-view-panel"
            tabIndex={view === item ? 0 : -1}
            onClick={() => {
              setView(item);
            }}
          >
            {VIEW_NAMES[item]}
            {item === 'checks' && checks > 0 ? (
              <>
                {' '}
                <span className="traffic-count bad">{checks}</span>
              </>
            ) : null}
          </button>
        ))}
      </div>
      <div id="traffic-view-panel" role="tabpanel" aria-labelledby={`traffic-view-${view}`} className="traffic-view">
        {view === 'request' ? (
          <>
            <Row name="Took">{entry.ms} ms</Row>
            <Row name="Served by">{SOURCE_NAMES[servedBy(entry)]}</Row>
            <Headers label="Request headers" headers={headerList(entry.req.headers)} />
            <Body label="Request body" value={entry.req.body} truncated={entry.req.truncated === true} />
          </>
        ) : view === 'response' ? (
          <>
            <Row name="Status">{entry.status === 0 ? 'Closed without a response' : entry.status}</Row>
            <Headers label="Response headers" headers={entry.res.headers === undefined ? null : headerList(entry.res.headers)} />
            <Body label="Response body" value={entry.res.body} truncated={entry.res.truncated === true} />
          </>
        ) : view === 'checks' ? (
          <Checks entry={entry} />
        ) : (
          <Timing entry={entry} />
        )}
      </div>
      <div className="traffic-detail-actions">
        <button type="button" className="primary" disabled={!replay.ok || replaying} aria-keyshortcuts="Meta+R Control+R" onClick={onReplay}>
          {replaying ? 'Replaying…' : 'Replay'} <kbd aria-hidden="true">{shortcutLabel(REPLAY_SHORTCUT)}</kbd>
        </button>
        {offerSave ? (
          <button
            type="button"
            disabled={block !== null}
            onClick={() => {
              setSaving(true);
            }}
          >
            Save as scenario
          </button>
        ) : null}
        {onOpenRequests === undefined || runnerRequest === null ? null : (
          <button
            type="button"
            onClick={() => {
              openInRequests(backend, runnerRequest);
              onOpenRequests();
            }}
          >
            Open in Requests
          </button>
        )}
      </div>
      {replay.ok ? null : <p className="traffic-muted">{replay.reason}</p>}
      {replay.ok && replay.leftOut.length > 0 ? (
        <p className="traffic-muted">Replay leaves out {replay.leftOut.join(', ')}: the log hides the value.</p>
      ) : null}
      {replay.ok && holdsHidden(entry.req.body) ? <p className="traffic-muted">Body fields hidden in the log are sent as [REDACTED].</p> : null}
      {offerSave && block !== null ? <p className="traffic-muted">{block}</p> : null}
      {offerSave && block === null && holdsHidden(entry.res.body) ? (
        <p className="traffic-muted">Save as scenario keeps response fields hidden in the log as [REDACTED].</p>
      ) : null}
      <p className="traffic-muted">Passwords, tokens and similar fields are hidden by the engine before they reach this screen.</p>
      {saving ? (
        <SaveMockDialog
          target={`${entry.method} ${entry.url}`}
          suggested={suggestedScenario(entry)}
          save={save}
          onClose={() => {
            setSaving(false);
          }}
        />
      ) : null}
    </aside>
  );
}
