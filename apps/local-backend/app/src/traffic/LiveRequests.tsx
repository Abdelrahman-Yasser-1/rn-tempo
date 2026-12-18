import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useApi } from '../api/context';
import type { BackendStatus, RequestEntry } from '../api/types';
import { useToast } from '../components';
import { markUsed } from '../guide/usage';
import { useRequestLog } from '../hooks/useRequestLog';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { replayOf, replayRow } from './detail';
import { LastHourBars } from './LastHourBars';
import { RequestDetail } from './RequestDetail';
import {
  filterTraffic,
  isError,
  lastHour,
  NO_TRAFFIC_FILTERS,
  servedBy,
  SOURCE_NAMES,
  SOURCES,
  STATUS_GROUPS,
  clock,
  toHar,
  type Source,
  type TrafficFilters,
} from './traffic';

const keyOf = (entry: RequestEntry): string => `${String(entry.id)}@${entry.at}`;
const SOURCE_TONE: Record<Source, string> = { mock: 'mock', passthrough: 'machine', captured: 'neutral', none: 'failed' };

/** Ticks every thirty seconds so the last-hour line moves on while nothing arrives. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30_000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

function Status({ status }: Readonly<{ status: number }>) {
  const tone = status === 0 || status >= 500 ? 'failed' : status >= 400 ? 'live' : 'healthy';
  return (
    <span className={`traffic-status ${tone}`}>
      <span aria-hidden="true">{isError({ status }) ? '▲' : '●'}</span> {status === 0 ? 'closed' : status}
    </span>
  );
}

/** A replay sent and waiting for its row: the newest id before it was sent, and what was sent. */
type Awaited = Readonly<{ after: number; method: string; url: string }>;

/**
 * Live requests (T1): the backend's request log, newest first, with who served each one, filters by source, status,
 * text and minute, the last-hour line, Pause, Clear with Undo and Export HAR. The engine redacts entries first. A row
 * opens the request detail (T2) beside the list; Replay there sends the request again and selects the new row.
 */
export function LiveRequests({
  backend,
  onKept,
  onOpenRequests,
}: Readonly<{ backend: BackendStatus; onKept?: (count: number) => void; onOpenRequests?: () => void }>) {
  const api = useApi();
  const { addToast } = useToast();
  const log = useRequestLog(backend.path);
  const now = useNow();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [paused, setPaused] = useState<readonly RequestEntry[] | null>(null);
  const [filters, setFilters] = useState<TrafficFilters>(NO_TRAFFIC_FILTERS);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [awaited, setAwaited] = useState<Awaited | null>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());

  const visible = useMemo(() => log.entries.filter((entry) => !hidden.has(keyOf(entry))), [log.entries, hidden]);
  const held = useMemo(() => (paused === null ? null : new Set(paused.map(keyOf))), [paused]);
  const fresh = held === null ? 0 : visible.filter((entry) => !held.has(keyOf(entry))).length;
  const base = paused === null ? visible : paused.filter((entry) => !hidden.has(keyOf(entry)));
  const shown = useMemo(() => filterTraffic(base, filters).reverse(), [base, filters]);
  const hour = useMemo(() => lastHour(visible, now), [visible, now]);
  const selected = shown.find((entry) => keyOf(entry) === selectedKey);
  useEffect(() => {
    onKept?.(visible.length);
  }, [onKept, visible.length]);
  // The replay's row, once it arrives: shown live and unfiltered, and selected (state set while rendering, as React
  // allows for a change that follows from new props or state, so no effect re-renders the list first).
  const arrived = awaited === null ? undefined : replayRow(visible, awaited.after, awaited.method, awaited.url);
  if (arrived !== undefined) {
    setAwaited(null);
    setPaused(null);
    if (filterTraffic([arrived], filters).length === 0) setFilters(NO_TRAFFIC_FILTERS);
    setSelectedKey(keyOf(arrived));
  }
  const filtered = filters.source !== 'all' || filters.status !== 'all' || filters.text.trim() !== '' || filters.minute !== null;

  const save = useMutation({
    mutationFn: () => {
      const origin = `${backend.scheme ?? 'http'}://localhost:${String(backend.port ?? backend.configuredPort ?? 80)}`;
      return api.saveExport(`${backend.name}-requests`, 'har', toHar(shown.slice().reverse(), origin));
    },
    onSuccess: (path) => {
      if (path !== null) setNote(`Saved ${String(shown.length)} ${shown.length === 1 ? 'request' : 'requests'} to ${path}.`);
    },
  });

  const replay = useMutation({
    mutationFn: async (entry: RequestEntry) => {
      const prepared = replayOf(entry);
      if (!prepared.ok) throw new Error(prepared.reason);
      const after = log.entries.reduce((max, item) => Math.max(max, item.id), 0);
      setAwaited({ after, method: prepared.request.method, url: prepared.request.path });
      return api.tryIt(backend.path, prepared.request);
    },
    onSuccess: () => {
      markUsed('replay');
    },
    onError: () => {
      setAwaited(null);
    },
  });
  const sendAgain = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'r') return;
    event.preventDefault();
    if (selected !== undefined && replayOf(selected).ok && !replay.isPending) replay.mutate(selected);
  };

  const clear = () => {
    const before = hidden;
    const count = visible.length;
    setHidden(new Set([...hidden, ...log.entries.map(keyOf)]));
    setPaused(null);
    setSelectedKey(null);
    addToast({
      message: `Cleared ${String(count)} ${count === 1 ? 'request' : 'requests'}.`,
      undo: {
        label: 'Undo',
        onClick: () => {
          setHidden(before);
        },
      },
    });
  };

  const step = (event: KeyboardEvent) => {
    if (selected === undefined || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    const index = shown.indexOf(selected);
    const next = shown[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next === undefined) return;
    event.preventDefault();
    setSelectedKey(keyOf(next));
    rows.current.get(keyOf(next))?.focus();
  };

  const state = paused !== null ? 'Paused' : log.connected ? 'Live' : 'Connecting…';
  return (
    <div className="traffic-live">
      <div className="traffic-head">
        <div>
          <h2>Live requests</h2>
          <p className="traffic-muted" role="status">
            {state} · {visible.length} kept{filtered ? ` · ${String(shown.length)} shown` : ''} · newest first
          </p>
        </div>
        <div className="traffic-actions">
          <button
            type="button"
            className="signal-quiet"
            onClick={() => {
              setPaused(paused === null ? visible : null);
            }}
          >
            {paused === null ? 'Pause' : fresh > 0 ? `Resume (${String(fresh)} new)` : 'Resume'}
          </button>
          <button type="button" className="signal-quiet" disabled={visible.length === 0} onClick={clear}>
            Clear
          </button>
          <button
            type="button"
            className="signal-quiet"
            disabled={shown.length === 0 || save.isPending}
            onClick={() => {
              save.mutate();
            }}
          >
            Export HAR
          </button>
        </div>
      </div>
      <LastHourBars
        hour={hour}
        minute={filters.minute}
        onMinute={(minute) => {
          setFilters({ ...filters, minute });
        }}
      />
      <div className="traffic-filters">
        <input
          type="search"
          className="traffic-search"
          aria-label="Filter by path, header or body text"
          placeholder="Filter by path, header or body text"
          value={filters.text}
          onChange={(event) => {
            setFilters({ ...filters, text: event.target.value });
          }}
        />
        <div className="traffic-seg" role="group" aria-label="Served by">
          {(['all', ...SOURCES] as const).map((source) => (
            <button
              key={source}
              type="button"
              aria-pressed={filters.source === source}
              onClick={() => {
                setFilters({ ...filters, source });
              }}
            >
              {source === 'all' ? 'All' : SOURCE_NAMES[source]}
            </button>
          ))}
        </div>
        <select
          aria-label="Status"
          value={filters.status}
          onChange={(event) => {
            setFilters({ ...filters, status: STATUS_GROUPS.find((group) => group === event.target.value) ?? 'all' });
          }}
        >
          {STATUS_GROUPS.map((group) => (
            <option key={group} value={group}>
              {group === 'all' ? 'Any status' : group === 'closed' ? 'Closed' : group}
            </option>
          ))}
        </select>
        {filters.minute === null ? null : (
          <button
            type="button"
            className="signal-quiet"
            aria-label={`Show every minute, not only ${clock(filters.minute)}`}
            onClick={() => {
              setFilters({ ...filters, minute: null });
            }}
          >
            {clock(filters.minute)} ×
          </button>
        )}
      </div>
      {note === null ? null : <p className="ok">{note}</p>}
      <ErrorNote error={log.error ?? (save.error === null ? null : errorMessage(save.error))} />
      <ErrorNote error={replay.error === null ? null : `Replay failed: ${errorMessage(replay.error)}`} />
      {visible.length === 0 ? (
        <p className="traffic-empty">No requests yet. Use your app, or send one with Try in Mocks.</p>
      ) : shown.length === 0 ? (
        <p className="traffic-empty">
          No requests match these filters.{' '}
          <button
            type="button"
            className="link"
            onClick={() => {
              setFilters(NO_TRAFFIC_FILTERS);
            }}
          >
            Clear filters
          </button>
        </p>
      ) : (
        <div className={selected === undefined ? 'traffic-body' : 'traffic-body split'} onKeyDown={sendAgain}>
          <div className="traffic-table-wrap" data-scroll-x>
            <table className="traffic-table" aria-label="Requests" onKeyDown={step}>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Method</th>
                  <th>Path</th>
                  <th>Status</th>
                  <th>Took</th>
                  <th>Served by</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((entry) => {
                  const key = keyOf(entry);
                  const source = servedBy(entry);
                  return (
                    <tr
                      key={key}
                      className={key === selectedKey ? 'on' : undefined}
                      onClick={() => {
                        setSelectedKey(key);
                      }}
                    >
                      <td className="traffic-mono">{new Date(entry.at).toLocaleTimeString()}</td>
                      <td>
                        <span className={`traffic-method ${entry.method.toLowerCase()}`}>{entry.method}</span>
                      </td>
                      <td className="traffic-path">
                        <button
                          ref={(element) => {
                            if (element === null) rows.current.delete(key);
                            else rows.current.set(key, element);
                          }}
                          type="button"
                          className="link traffic-mono"
                          aria-current={key === selectedKey ? 'true' : undefined}
                          onClick={() => {
                            setSelectedKey(key);
                          }}
                        >
                          {entry.url}
                        </button>
                        {entry.operation === undefined ? null : <span className="traffic-muted"> {entry.operation}</span>}
                        {entry.requestIssues === undefined ? null : (
                          <span className="traffic-chip failed" title="This request breaks the API spec">
                            breaks spec
                          </span>
                        )}
                      </td>
                      <td>
                        <Status status={entry.status} />
                      </td>
                      <td className="traffic-mono">{entry.ms} ms</td>
                      <td>
                        <span className={`traffic-chip ${SOURCE_TONE[source]}`}>{SOURCE_NAMES[source]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {selected === undefined ? null : (
            <RequestDetail
              backend={backend.path}
              entry={selected}
              onClose={() => {
                setSelectedKey(null);
              }}
              onReplay={() => {
                replay.mutate(selected);
              }}
              replaying={replay.isPending}
              onOpenRequests={onOpenRequests}
            />
          )}
        </div>
      )}
    </div>
  );
}
