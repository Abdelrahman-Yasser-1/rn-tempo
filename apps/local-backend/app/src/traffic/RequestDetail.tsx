import type { MatchedBy, RequestEntry } from '../api/types';
import { bodyText, networkNote } from '../lib/requests';
import { servedBy, SOURCE_NAMES } from './traffic';

const MATCHED: Record<MatchedBy, string> = {
  header: 'the scenario header',
  then: 'the scenario before it',
  forced: 'the scenario picked in Mocks',
  when: 'a when-condition',
  normal: 'the default response',
};

/** One line on why this response was sent, or `null` when no endpoint chose it. */
function matchedLine(entry: RequestEntry): string | null {
  if (entry.matchedBy === undefined) return null;
  if (entry.scenario === undefined) return `Matched by ${MATCHED[entry.matchedBy]}.`;
  return `Matched by ${MATCHED[entry.matchedBy]}: scenario "${entry.scenario}".`;
}

/** The request beside the list: what came in and what went back. Replay and Save as scenario come in a later part. */
export function RequestDetail({ entry, onClose }: Readonly<{ entry: RequestEntry; onClose: () => void }>) {
  const note = networkNote(entry.network);
  const matched = matchedLine(entry);
  return (
    <aside className="traffic-detail" aria-label="Request detail">
      <div className="traffic-detail-head">
        <h3>
          <span className={`traffic-method ${entry.method.toLowerCase()}`}>{entry.method}</span>{' '}
          <span className="traffic-mono">{entry.url}</span>
          {entry.operation === undefined ? null : <span className="traffic-muted"> {entry.operation}</span>}
        </h3>
        <button type="button" className="ghost" onClick={onClose} aria-label="Close detail">
          ×
        </button>
      </div>
      <p className="traffic-muted">
        {entry.status === 0 ? 'Closed without a response' : `Status ${String(entry.status)}`} in {entry.ms} ms at{' '}
        {new Date(entry.at).toLocaleTimeString()} · served by {SOURCE_NAMES[servedBy(entry)]}
      </p>
      {matched === null ? null : <p className="traffic-muted">{matched}</p>}
      {note === null ? null : <p className="traffic-muted">Network: {note}.</p>}
      {entry.missingHeaders === undefined ? null : (
        <p className="traffic-muted">Missing required headers: {entry.missingHeaders.join(', ')}.</p>
      )}
      {entry.requestIssues === undefined ? null : (
        <section aria-label="Breaks the API spec">
          <h4>Breaks the API spec</h4>
          <p className="traffic-muted">
            The endpoint sent its response anyway. Set invalidRequests to reject in backend.json to send 400 instead.
          </p>
          <ul>
            {entry.requestIssues.map((issue) => (
              <li key={issue.path}>
                <code>{issue.path}</code>: {issue.message}
              </li>
            ))}
          </ul>
        </section>
      )}
      <h4>Request headers</h4>
      <pre>{bodyText(entry.req.headers, undefined)}</pre>
      <h4>Request body</h4>
      <pre>{bodyText(entry.req.body, entry.req.truncated)}</pre>
      <h4>Response body</h4>
      <pre>{bodyText(entry.res.body, entry.res.truncated)}</pre>
      <p className="traffic-muted">Passwords, tokens and similar fields are hidden by the engine before they reach this screen.</p>
    </aside>
  );
}
