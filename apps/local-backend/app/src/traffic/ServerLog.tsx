import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { keys } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import {
  filterLog,
  LEVEL_FILTER_NAMES,
  LEVEL_FILTERS,
  LEVEL_MARKS,
  loadLevelFilter,
  logClock,
  logSummary,
  readLog,
  saveLevelFilter,
  type LevelFilter,
} from './serverLog';

type View = 'readable' | 'raw';

/**
 * The server log (T3): the engine's own log, newest first, as time, level (shape and word) and a message, with a level
 * filter remembered per backend, a search and Follow new lines. Raw shows the lines exactly as the engine wrote them,
 * with Copy all and Save as file beside it. The engine keeps the last 200 lines here; they are read every three seconds
 * while Follow is on.
 */
export function ServerLog({ backend }: Readonly<{ backend: BackendStatus }>) {
  const api = useApi();
  const [view, setView] = useState<View>('readable');
  const [level, setLevel] = useState<LevelFilter>(() => loadLevelFilter(backend.path));
  const [text, setText] = useState('');
  const [follow, setFollow] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const log = useQuery({
    queryKey: keys.admin(backend.path, 'engine-log'),
    queryFn: () => api.engineLog(backend.path),
    refetchInterval: follow ? 3000 : false,
  });
  const rawLines = useMemo(() => log.data ?? [], [log.data]);
  const lines = useMemo(() => readLog(rawLines), [rawLines]);
  const shown = useMemo(() => filterLog(lines, level, text), [lines, level, text]);
  const rawText = rawLines.join('\n');

  const save = useMutation({
    mutationFn: () => api.saveExport(`${backend.name}-server`, 'log', `${rawText}\n`),
    onSuccess: (path) => {
      if (path !== null) setNote(`Saved the server log to ${path}.`);
    },
  });
  const copy = useMutation({
    mutationFn: () => navigator.clipboard.writeText(rawText),
    onSuccess: () => {
      setNote(`Copied ${String(rawLines.length)} ${rawLines.length === 1 ? 'line' : 'lines'}.`);
    },
  });
  const pickLevel = (next: LevelFilter) => {
    setLevel(next);
    saveLevelFilter(backend.path, next);
  };

  const empty = lines.length === 0;
  return (
    <div className="traffic-log">
      <div className="traffic-head">
        <div>
          <h2>Server log</h2>
          <p className="traffic-muted" role="status">
            {empty ? 'Nothing written yet' : `${logSummary(lines)} · newest first`}
          </p>
        </div>
        <div className="traffic-actions">
          <div className="traffic-seg" role="group" aria-label="View">
            {(['readable', 'raw'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => {
                  setView(id);
                }}
              >
                {id === 'readable' ? 'Readable' : 'Raw'}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="signal-quiet"
            disabled={empty || copy.isPending}
            onClick={() => {
              copy.mutate();
            }}
          >
            Copy all
          </button>
          <button
            type="button"
            className="signal-quiet"
            disabled={empty || save.isPending}
            onClick={() => {
              save.mutate();
            }}
          >
            Save as file…
          </button>
        </div>
      </div>
      {view === 'readable' ? (
        <div className="traffic-filters">
          <div className="traffic-seg" role="group" aria-label="Level">
            {LEVEL_FILTERS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={level === id}
                onClick={() => {
                  pickLevel(id);
                }}
              >
                {LEVEL_FILTER_NAMES[id]}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="traffic-search"
            aria-label="Search the log"
            placeholder="Search the log"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
          <label className="traffic-follow">
            <input
              type="checkbox"
              role="switch"
              className="traffic-switch"
              checked={follow}
              onChange={(event) => {
                setFollow(event.target.checked);
              }}
            />
            Follow new lines
          </label>
        </div>
      ) : null}
      {note === null ? null : <p className="ok">{note}</p>}
      <ErrorNote
        error={
          log.error === null
            ? copy.error === null
              ? save.error === null
                ? null
                : errorMessage(save.error)
              : `Copy failed: ${errorMessage(copy.error)}`
            : errorMessage(log.error)
        }
      />
      {empty ? (
        <p className="traffic-empty">
          {log.isPending ? 'Reading the log…' : 'The engine has not written anything yet. Start the backend and its log appears here.'}
        </p>
      ) : view === 'raw' ? (
        <pre className="traffic-raw" aria-label="Raw log" tabIndex={0}>
          {rawText}
        </pre>
      ) : shown.length === 0 ? (
        <p className="traffic-empty">
          No lines match.{' '}
          <button
            type="button"
            className="link"
            onClick={() => {
              setText('');
              pickLevel('all');
            }}
          >
            Show every line
          </button>
        </p>
      ) : (
        <ol className="traffic-log-lines" aria-label="Log lines">
          {shown.map((line) => (
            <li key={line.index} className={`traffic-log-line ${line.level}`}>
              {line.at === null ? (
                <span className="traffic-log-time" />
              ) : (
                <time className="traffic-log-time" dateTime={new Date(line.at).toISOString()}>
                  {logClock(line.at)}
                </time>
              )}
              <span className="traffic-log-level">
                <span aria-hidden="true">{LEVEL_MARKS[line.level]}</span> {line.level}
              </span>
              <span className="traffic-log-message">
                {line.message}
                {line.details === '' ? null : <span className="traffic-log-details"> {line.details}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
