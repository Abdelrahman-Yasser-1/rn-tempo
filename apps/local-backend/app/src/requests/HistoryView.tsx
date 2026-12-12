import { useState } from 'react';

import type { RunnerHistoryEntry } from '../api/admin-api.gen';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  EMPTY_FILTER,
  HISTORY_CAP,
  NO_ENVIRONMENT,
  STATUS_FILTERS,
  bodyText,
  filterHistory,
  historyChoices,
  historyKey,
  sentAt,
  type HistoryFilter,
  type StatusFilter,
} from './history';
import { formatSize, shortUrl, statusTone } from './model';

export type HistoryViewProps = Readonly<{
  entries: readonly RunnerHistoryEntry[];
  canWrite: boolean;
  onRestore: (entry: RunnerHistoryEntry) => void;
  onSave: (entry: RunnerHistoryEntry) => void;
  copyCurl: (entry: RunnerHistoryEntry) => Promise<void>;
  onClear: () => Promise<void>;
  onClose: () => void;
}>;

const methodChip = (method: string) => (
  <span className={`runner-method m-${method.toLowerCase()}`}>
    {method === 'DELETE' ? 'DEL' : method}
  </span>
);

const statusCell = (entry: RunnerHistoryEntry) =>
  entry.status === undefined ? (
    <span className="runner-run-bad">no answer</span>
  ) : (
    <span className={`runner-status ${statusTone(entry.status)}`}>{entry.status}</span>
  );

/**
 * History (R11, T17.E1): the latest sends of this backend, newest first and capped, with filters for the text of the URL
 * and body, method, status and environment; a send opens back in the editor as a new tab with its environment, or is
 * saved as a request.
 */
export function HistoryView({
  entries,
  canWrite,
  onRestore,
  onSave,
  copyCurl,
  onClear,
  onClose,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>(EMPTY_FILTER);
  const [picked, setPicked] = useState<string>();
  const [clearing, setClearing] = useState(false);
  const [note, setNote] = useState<{ text: string; failed?: boolean }>();
  const shown = filterHistory(entries, filter);
  const choices = historyChoices(entries);
  const selected = shown.find((entry) => historyKey(entry) === picked) ?? shown[0];
  const set = (change: Partial<HistoryFilter>) => {
    setFilter((current) => ({ ...current, ...change }));
  };
  const filtered = JSON.stringify(filter) !== JSON.stringify(EMPTY_FILTER);

  const copy = (entry: RunnerHistoryEntry) => {
    copyCurl(entry).then(
      () => {
        setNote({ text: 'Copied as cURL.' });
      },
      () => {
        setNote({ text: 'The clipboard refused the command.', failed: true });
      },
    );
  };
  const clear = () => {
    setClearing(false);
    onClear().then(
      () => {
        setNote({ text: 'History cleared.' });
      },
      (failure: unknown) => {
        setNote({
          text: `Could not clear the history: ${failure instanceof Error ? failure.message : String(failure)}`,
          failed: true,
        });
      },
    );
  };

  const body = selected === undefined ? '' : bodyText(selected.request);

  return (
    <section className="runner-run runner-history-view" aria-label="History">
      <header className="runner-run-head">
        <div>
          <h2>History</h2>
          <p className="runner-muted">
            {entries.length} of {HISTORY_CAP} kept · newest first
          </p>
        </div>
        <div className="runner-run-actions">
          {canWrite && (
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={() => {
                setClearing(true);
              }}
            >
              Clear history…
            </button>
          )}
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </header>
      {note !== undefined && (
        <p
          role={note.failed === true ? 'alert' : 'status'}
          className={note.failed === true ? 'runner-error' : 'runner-muted'}
        >
          {note.text}
        </p>
      )}
      {entries.length === 0 ? (
        <p className="runner-muted">Nothing sent yet. Each send adds a row here.</p>
      ) : (
        <>
          <div className="runner-history-filters">
            <input
              type="search"
              aria-label="Search URL and body"
              placeholder="Search URL and body"
              value={filter.text}
              onChange={(event) => {
                set({ text: event.target.value });
              }}
            />
            <select
              aria-label="Method"
              value={filter.method}
              onChange={(event) => {
                set({ method: event.target.value });
              }}
            >
              <option value="">Any method</option>
              {choices.methods.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
            <select
              aria-label="Status"
              value={filter.status}
              onChange={(event) => {
                set({ status: event.target.value as StatusFilter });
              }}
            >
              {STATUS_FILTERS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Environment"
              value={filter.environment}
              onChange={(event) => {
                set({ environment: event.target.value });
              }}
            >
              <option value="">Any environment</option>
              {choices.environments.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              {choices.withoutEnvironment && <option value={NO_ENVIRONMENT}>No environment</option>}
            </select>
          </div>
          {shown.length === 0 ? (
            <div className="runner-muted">
              <p>No sends match these filters.</p>
              <button
                type="button"
                onClick={() => {
                  setFilter(EMPTY_FILTER);
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="runner-history-grid">
              <table className="runner-run-table">
                <thead>
                  <tr>
                    <th>Sent</th>
                    <th>Request</th>
                    <th>Status</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((entry) => {
                    const key = historyKey(entry);
                    const on = selected !== undefined && historyKey(selected) === key;
                    return (
                      <tr key={key} className={on ? 'on' : undefined}>
                        <td title={new Date(entry.at).toLocaleString()}>{sentAt(entry.at)}</td>
                        <td>
                          <button
                            type="button"
                            className="runner-run-open"
                            aria-pressed={on}
                            title={`${entry.request.method} ${entry.request.url}`}
                            onClick={() => {
                              setPicked(key);
                            }}
                          >
                            {methodChip(entry.request.method)}
                            <span>{shortUrl(entry.request.url)}</span>
                          </button>
                        </td>
                        <td>{statusCell(entry)}</td>
                        <td>{entry.totalMs === undefined ? '' : `${String(entry.totalMs)} ms`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {selected !== undefined && (
                <aside className="runner-history-card" aria-label="Send">
                  <div className="runner-history-card-head">
                    {methodChip(selected.request.method)}
                    <span className="runner-history-url">{selected.request.url}</span>
                    {statusCell(selected)}
                  </div>
                  <dl className="runner-history-facts">
                    <dt>Sent</dt>
                    <dd>{new Date(selected.at).toLocaleString()}</dd>
                    <dt>Environment</dt>
                    <dd>{selected.environment ?? 'None'}</dd>
                    {selected.size !== undefined && (
                      <>
                        <dt>Size</dt>
                        <dd>{formatSize(selected.size)}</dd>
                      </>
                    )}
                    <dt>Headers</dt>
                    <dd>{selected.request.headers.length}</dd>
                    {selected.error !== undefined && (
                      <>
                        <dt>No answer</dt>
                        <dd>{selected.error}</dd>
                      </>
                    )}
                  </dl>
                  {body !== '' && (
                    <pre className="runner-pre" aria-label="Body" tabIndex={0}>
                      {body}
                    </pre>
                  )}
                  <div className="runner-run-actions">
                    <button
                      type="button"
                      className="primary"
                      onClick={() => {
                        onRestore(selected);
                      }}
                    >
                      Restore into editor
                    </button>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => {
                          onSave(selected);
                        }}
                      >
                        Save as request
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        copy(selected);
                      }}
                    >
                      Copy as cURL
                    </button>
                  </div>
                </aside>
              )}
            </div>
          )}
          {filtered && shown.length > 0 && (
            <p className="runner-muted">
              Showing {shown.length} of {entries.length}.
            </p>
          )}
        </>
      )}
      <ConfirmDialog
        open={clearing}
        title="Clear history?"
        description={`This removes all ${String(entries.length)} send${entries.length === 1 ? '' : 's'} kept for this backend. Saved requests and environments stay.`}
        confirmLabel="Clear history"
        cancelLabel="Cancel"
        danger
        onConfirm={clear}
        onCancel={() => {
          setClearing(false);
        }}
      />
    </section>
  );
}
