import { useState } from 'react';

import type {
  RunnerEnvironment,
  RunnerFolder,
  RunnerHistoryEntry,
  RunnerRequestSummary,
  RunnerTree,
} from '../api/admin-api.gen';
import { shortcutLabel } from '../commands/registry';
import { shortUrl } from './model';

export type CollectionsPaneProps = Readonly<{
  tree: RunnerTree | undefined;
  environments: readonly RunnerEnvironment[];
  /** Environment files that could not be read. */
  environmentProblems?: readonly { name: string; message: string }[];
  environment: string;
  history: readonly RunnerHistoryEntry[];
  /** The saved request open in the current tab, marked in the list. */
  current?: string;
  /** Saved requests open with unsaved edits, marked with a dot. */
  edited: ReadonlySet<string>;
  canWrite: boolean;
  error?: string | null;
  onOpen: (summary: RunnerRequestSummary) => void;
  onNew: () => void;
  onEnvironment: (name: string) => void;
  /** Opens the environments editor. */
  onManage?: () => void;
  onRestore: (entry: RunnerHistoryEntry) => void;
  /** Opens History (R11) with every send kept. */
  onHistory: () => void;
  /** Runs every saved request of a collection or folder (R13); left out for viewers. */
  onRun?: (path: string) => void;
}>;

/** How many history rows the sidebar shows; the engine keeps the last 200. */
const HISTORY_ROWS = 8;

const matches = (summary: RunnerRequestSummary, filter: string): boolean => {
  const needle = filter.trim().toLowerCase();
  return (
    needle === '' ||
    `${summary.method} ${summary.name} ${summary.url}`.toLowerCase().includes(needle)
  );
};

function countOf(folder: RunnerFolder): number {
  return folder.requests.length + folder.folders.reduce((sum, child) => sum + countOf(child), 0);
}

function Method({ method }: { method: string }) {
  return (
    <span className={`runner-method m-${method.toLowerCase()}`}>
      {method === 'DELETE' ? 'DEL' : method}
    </span>
  );
}

function Folder({
  folder,
  depth,
  filter,
  props,
}: {
  folder: RunnerFolder;
  depth: number;
  filter: string;
  props: CollectionsPaneProps;
}) {
  const [open, setOpen] = useState(true);
  const requests = folder.requests.filter((summary) => matches(summary, filter));
  const shown = open || filter.trim() !== '';
  return (
    <li>
      <div className="runner-folder-row">
        <button
          type="button"
          className="runner-folder"
          aria-expanded={shown}
          style={{ paddingLeft: `${String(8 + depth * 14)}px` }}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <span aria-hidden="true" className="runner-chevron">
            {shown ? '▾' : '▸'}
          </span>
          <span className="runner-folder-name">{folder.name}</span>
          <span className="runner-count">{countOf(folder)}</span>
        </button>
        {props.onRun !== undefined && (
          <button
            type="button"
            className="runner-folder-run"
            aria-label={`Run ${folder.path}`}
            title={`Run every request in ${folder.name}`}
            onClick={() => {
              props.onRun?.(folder.path);
            }}
          >
            Run
          </button>
        )}
      </div>
      {shown && (
        <ul>
          {folder.folders.map((child) => (
            <Folder
              key={child.path}
              folder={child}
              depth={depth + 1}
              filter={filter}
              props={props}
            />
          ))}
          {requests.map((summary) => (
            <li key={summary.path}>
              <button
                type="button"
                className="runner-request"
                aria-current={props.current === summary.path ? 'true' : undefined}
                style={{ paddingLeft: `${String(14 + depth * 14)}px` }}
                onClick={() => {
                  props.onOpen(summary);
                }}
              >
                <Method method={summary.method} />
                <span className="runner-request-name">{summary.name}</span>
                {props.edited.has(summary.path) && (
                  <span className="runner-dot" aria-label="Unsaved edits" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The left column of Requests (R1): saved collections, the environments and the latest sends. */
export function CollectionsPane(props: CollectionsPaneProps) {
  const [filter, setFilter] = useState('');
  const { tree, environments, environment, history } = props;
  return (
    <nav className="runner-collections" aria-label="Collections">
      <div className="runner-collections-head">
        <h2>Collections</h2>
        {props.canWrite && (
          <button
            type="button"
            className="ghost"
            aria-label="New request"
            title="New request"
            onClick={props.onNew}
          >
            +
          </button>
        )}
      </div>
      <input
        type="search"
        className="runner-filter"
        aria-label="Filter requests"
        placeholder="Filter requests"
        value={filter}
        onChange={(event) => {
          setFilter(event.target.value);
        }}
      />
      {props.error ? <p role="alert">{props.error}</p> : null}
      {tree === undefined ? null : tree.collections.length === 0 ? (
        <p className="runner-muted">
          No saved requests yet. Send one, then Save to keep it as a file in this backend's folder.
        </p>
      ) : (
        <ul className="runner-tree">
          {tree.collections.map((collection) => (
            <Folder
              key={collection.path}
              folder={collection}
              depth={0}
              filter={filter}
              props={props}
            />
          ))}
        </ul>
      )}
      {tree !== undefined && tree.problems.length > 0 && (
        <p className="runner-muted">
          {tree.problems.length === 1 ? '1 file' : `${String(tree.problems.length)} files`} could
          not be read and {tree.problems.length === 1 ? 'is' : 'are'} left as{' '}
          {tree.problems.length === 1 ? 'it is' : 'they are'}:{' '}
          {tree.problems.map((problem) => problem.path).join(', ')}.
        </p>
      )}
      <h3 className="runner-section">Environments</h3>
      <ul className="runner-environments" aria-label="Environments">
        {environments.map((item) => (
          <li key={item.name}>
            <button
              type="button"
              aria-pressed={item.name === environment}
              onClick={() => {
                props.onEnvironment(item.name);
              }}
            >
              <span className="runner-env-dot" aria-hidden="true" />
              <span>{item.name}</span>
              {item.name === environment && <span className="runner-count">active</span>}
            </button>
          </li>
        ))}
      </ul>
      {props.onManage !== undefined && (
        <button type="button" className="runner-manage" onClick={props.onManage}>
          Manage environments
        </button>
      )}
      {props.environmentProblems !== undefined && props.environmentProblems.length > 0 && (
        <p className="runner-muted">
          Could not read{' '}
          {props.environmentProblems
            .map((problem) => `environments/${problem.name}.json`)
            .join(', ')}
          .
        </p>
      )}
      {history.length > 0 && (
        <>
          <div className="runner-section-row">
            <h3 className="runner-section">History</h3>
            <button
              type="button"
              className="runner-section-more"
              title={`All sends (${shortcutLabel({ key: 'Y' })})`}
              onClick={props.onHistory}
            >
              Show all
            </button>
          </div>
          <ul className="runner-history" aria-label="History">
            {history.slice(0, HISTORY_ROWS).map((entry) => (
              <li key={`${entry.at}-${entry.request.method}-${entry.request.url}`}>
                <button
                  type="button"
                  title={`${entry.request.method} ${entry.request.url}, sent ${new Date(entry.at).toLocaleString()}`}
                  onClick={() => {
                    props.onRestore(entry);
                  }}
                >
                  <Method method={entry.request.method} />
                  <span className="runner-request-name">{shortUrl(entry.request.url)}</span>
                  <span
                    className={
                      entry.status !== undefined && entry.status >= 400
                        ? 'runner-count bad'
                        : 'runner-count'
                    }
                  >
                    {entry.error !== undefined
                      ? 'failed'
                      : entry.status !== undefined && entry.status >= 400
                        ? String(entry.status)
                        : entry.totalMs !== undefined
                          ? `${String(entry.totalMs)}ms`
                          : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </nav>
  );
}
