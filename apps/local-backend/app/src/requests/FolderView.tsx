import { useState, type DragEvent, type KeyboardEvent } from 'react';

import type { RunnerFolder, RunnerFolderSettings, RunnerRunReport } from '../api/admin-api.gen';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ContextMenu, menuPosition } from '../components/ContextMenu';
import type { MenuItem, MenuPosition } from '../components/ContextMenu';
import { Modal } from '../ui/Modal';
import { FolderSettings } from './FolderSettings';
import {
  countRequests,
  lastName,
  lastResult,
  lastRunOf,
  nameProblem,
  parentOf,
  reordered,
} from './folders';
import { statusTone } from './model';

export type FolderViewProps = Readonly<{
  folder: RunnerFolder;
  /** The runs this session made, newest first, for each request's last result. */
  runs: readonly RunnerRunReport[];
  /** Every folder of the tree, for Move to. */
  folders: readonly string[];
  /** The names already used beside this folder, for Rename. */
  siblings: readonly string[];
  canWrite: boolean;
  onOpenRequest: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onNewRequest: () => void;
  onRun: () => void;
  onNewFolder: (name: string) => Promise<void>;
  onRename: (name: string) => Promise<void>;
  onMove: (from: string, toFolder: string) => Promise<void>;
  onDelete: () => Promise<void>;
  /** Copies a request or folder beside itself; resolves to the copy's path. */
  onDuplicate: (path: string, kind: 'request' | 'folder') => Promise<string>;
  /** Shows a request's file or a folder in the file manager. Left out where the shell cannot (the browser). */
  onReveal?: (path: string, kind: 'request' | 'folder') => Promise<void>;
  /** Sets the order of what the folder holds: its folders' and requests' names, in the order shown. */
  onReorder: (order: string[]) => Promise<void>;
  /** The folder's own variables and auth, or undefined while they load. */
  settings: RunnerFolderSettings | undefined;
  onSaveSettings: (settings: RunnerFolderSettings) => Promise<void>;
  onClose: () => void;
}>;

type Order = Readonly<{ folders: string[]; requests: string[] }>;
type Drop = Readonly<{ kind: 'request' | 'folder'; name: string; after: boolean }>;

/** Sorts `items` by their names' place in `names`. */
const inOrder = <T extends { name: string }>(items: readonly T[], names: readonly string[]): T[] =>
  [...items].sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));

type Entry = Readonly<{ path: string; name: string; kind: 'request' | 'folder' }>;

const failure = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function NameDialog({
  title,
  label,
  initial,
  taken,
  confirmLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  label: string;
  initial: string;
  taken: readonly string[];
  confirmLabel: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problem = name.trim() === initial ? null : nameProblem(name, taken);
  const unchanged = name.trim() === initial;
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (problem !== null || unchanged || busy) return;
          setBusy(true);
          setError(null);
          onSubmit(name.trim()).then(onClose, (reason: unknown) => {
            setBusy(false);
            setError(failure(reason));
          });
        }}
      >
        <label>
          {label}
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        {problem !== null && name.trim() !== '' && <p className="runner-error">{problem}</p>}
        {error !== null && (
          <p role="alert" className="runner-error">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={problem !== null || unchanged || busy}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * A collection or folder (R10, T17.E1): its requests and folders as files under `requests/`, each request's file and
 * last run, Move to another folder, and New request, New folder, Rename, Delete and Run folder.
 */
export function FolderView({
  folder,
  runs,
  folders,
  siblings,
  canWrite,
  onOpenRequest,
  onOpenFolder,
  onNewRequest,
  onRun,
  onNewFolder,
  onRename,
  onMove,
  onDelete,
  onDuplicate,
  onReveal,
  onReorder,
  settings,
  onSaveSettings,
  onClose,
}: FolderViewProps) {
  const [asking, setAsking] = useState<'folder' | 'rename' | 'delete' | null>(null);
  const [shown, setShown] = useState<Order | null>(null);
  const [dragging, setDragging] = useState<{ kind: 'request' | 'folder'; name: string } | null>(
    null,
  );
  const [drop, setDrop] = useState<Drop | null>(null);
  const [menu, setMenu] = useState<{
    entry: Entry;
    position: MenuPosition;
    returnFocus: HTMLElement;
  } | null>(null);
  const [note, setNote] = useState<{ text: string; failed?: boolean }>();
  const total = countRequests(folder);
  const run = lastRunOf(runs, folder.path);
  const ran = run?.results.filter((result) => result.path.startsWith(`${folder.path}/`)) ?? [];
  const isCollection = parentOf(folder.path) === '';
  const kind = isCollection ? 'collection' : 'folder';
  const taken = [
    ...folder.folders.map((child) => child.name),
    ...folder.requests.map((item) => item.name),
  ];

  const move = (from: string, to: string) => {
    onMove(from, to).then(
      () => {
        setNote({ text: `Moved ${lastName(from)} to ${to}.` });
      },
      (reason: unknown) => {
        setNote({ text: `Could not move ${lastName(from)}: ${failure(reason)}`, failed: true });
      },
    );
  };
  const childFolders = shown === null ? folder.folders : inOrder(folder.folders, shown.folders);
  const childRequests = shown === null ? folder.requests : inOrder(folder.requests, shown.requests);
  const reorder = (kind: 'request' | 'folder', name: string, target: string, after: boolean) => {
    const current: Order = {
      folders: childFolders.map((item) => item.name),
      requests: childRequests.map((item) => item.name),
    };
    const list = kind === 'folder' ? current.folders : current.requests;
    const next = reordered(list, name, target, after);
    if (next.join('/') === list.join('/')) return;
    const order: Order =
      kind === 'folder' ? { ...current, folders: next } : { ...current, requests: next };
    setShown(order);
    onReorder([...order.folders, ...order.requests]).then(
      () => {
        setShown(null);
        setNote({
          text: `Moved ${name} to place ${String(next.indexOf(name) + 1)} of ${String(next.length)}.`,
        });
      },
      (reason: unknown) => {
        setShown(null);
        setNote({ text: `Could not reorder ${name}: ${failure(reason)}`, failed: true });
      },
    );
  };
  /** Option (Alt) and an arrow moves a row one place up or down among its kind. */
  const reorderKey = (
    event: KeyboardEvent,
    kind: 'request' | 'folder',
    name: string,
    names: readonly string[],
  ) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const index = names.indexOf(name);
    const up = event.key === 'ArrowUp';
    const target = names[up ? index - 1 : index + 1];
    if (target !== undefined) reorder(kind, name, target, !up);
  };
  const dropProps = (kind: 'request' | 'folder', name: string) =>
    canWrite
      ? {
          onDragOver: (event: DragEvent<HTMLTableRowElement>) => {
            if (dragging?.kind !== kind) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            const box = event.currentTarget.getBoundingClientRect();
            const after = event.clientY > box.top + box.height / 2;
            if (drop?.name !== name || drop.kind !== kind || drop.after !== after)
              setDrop({ kind, name, after });
          },
          onDrop: (event: DragEvent<HTMLTableRowElement>) => {
            if (dragging?.kind !== kind) return;
            event.preventDefault();
            const box = event.currentTarget.getBoundingClientRect();
            const after = event.clientY > box.top + box.height / 2;
            reorder(kind, dragging.name, name, after);
            setDrop(null);
            setDragging(null);
          },
        }
      : {};
  const dropClass = (kind: 'request' | 'folder', name: string): string | undefined =>
    drop?.kind === kind && drop.name === name
      ? drop.after
        ? 'runner-drop-after'
        : 'runner-drop-before'
      : undefined;
  const handle = (kind: 'request' | 'folder', name: string, names: readonly string[]) =>
    canWrite && (
      <td className="runner-folder-handle">
        <button
          type="button"
          draggable
          aria-label={`Reorder ${name}`}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          title="Drag to reorder, or press Option and an arrow key"
          onKeyDown={(event) => {
            reorderKey(event, kind, name, names);
          }}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', name);
            const row = event.currentTarget.closest('tr');
            if (row !== null && typeof event.dataTransfer.setDragImage === 'function')
              event.dataTransfer.setDragImage(row, 16, 16);
            setDragging({ kind, name });
          }}
          onDragEnd={() => {
            setDragging(null);
            setDrop(null);
          }}
        >
          <span aria-hidden="true">⠿</span>
        </button>
      </td>
    );
  const duplicate = (entry: Entry) => {
    onDuplicate(entry.path, entry.kind).then(
      (copy) => {
        setNote({ text: `Duplicated ${entry.name} as ${lastName(copy)}.` });
      },
      (reason: unknown) => {
        setNote({ text: `Could not duplicate ${entry.name}: ${failure(reason)}`, failed: true });
      },
    );
  };
  const reveal = (entry: Entry) => {
    onReveal?.(entry.path, entry.kind).catch((reason: unknown) => {
      setNote({ text: `Could not show ${entry.name}: ${failure(reason)}`, failed: true });
    });
  };
  const menuItems = (entry: Entry): MenuItem[] => [
    {
      id: 'open',
      label: entry.kind === 'request' ? 'Open' : 'Show folder',
      onSelect: () => {
        if (entry.kind === 'request') onOpenRequest(entry.path);
        else onOpenFolder(entry.path);
      },
    },
    ...(canWrite
      ? [
          {
            id: 'duplicate',
            label: 'Duplicate',
            onSelect: () => {
              duplicate(entry);
            },
          },
        ]
      : []),
    ...(onReveal === undefined
      ? []
      : [
          {
            id: 'reveal',
            label: entry.kind === 'request' ? 'Reveal file' : 'Reveal folder',
            onSelect: () => {
              reveal(entry);
            },
          },
        ]),
  ];
  const openMenu = (entry: Entry, element: HTMLElement, position?: MenuPosition) => {
    setMenu({ entry, position: position ?? menuPosition(element), returnFocus: element });
  };
  const actions = (entry: Entry) => (
    <td className="runner-folder-actions">
      <button
        type="button"
        className="runner-folder-more"
        aria-label={`More for ${entry.name}`}
        aria-haspopup="menu"
        onClick={(event) => {
          openMenu(entry, event.currentTarget);
        }}
      >
        ⋯
      </button>
    </td>
  );
  const remove = () => {
    setAsking(null);
    onDelete().catch((reason: unknown) => {
      setNote({ text: `Could not delete ${folder.name}: ${failure(reason)}`, failed: true });
    });
  };

  return (
    <section className="runner-run runner-folder-view" aria-label={`Folder ${folder.path}`}>
      <header className="runner-run-head">
        <div>
          <h2>
            <span aria-hidden="true">▤ </span>
            {folder.name}
          </h2>
          <p className="runner-muted">
            {[
              `${String(total)} request${total === 1 ? '' : 's'}`,
              `requests/${folder.path}/`,
              ...(run === undefined || ran.length === 0
                ? []
                : [
                    `last run ${new Date(run.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, ${String(ran.filter((result) => result.passed).length)} of ${String(ran.length)} passed`,
                  ]),
            ].join(' · ')}
          </p>
        </div>
        <div className="runner-run-actions">
          {canWrite && (
            <>
              <button type="button" onClick={onNewRequest}>
                New request
              </button>
              <button
                type="button"
                onClick={() => {
                  setAsking('folder');
                }}
              >
                New folder…
              </button>
              <button
                type="button"
                onClick={() => {
                  setAsking('rename');
                }}
              >
                Rename…
              </button>
              <button
                type="button"
                onClick={() => {
                  duplicate({ path: folder.path, name: folder.name, kind: 'folder' });
                }}
              >
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => {
                  setAsking('delete');
                }}
              >
                Delete…
              </button>
              <button type="button" className="primary" disabled={total === 0} onClick={onRun}>
                Run {kind}
              </button>
            </>
          )}
          {onReveal !== undefined && (
            <button
              type="button"
              onClick={() => {
                reveal({ path: folder.path, name: folder.name, kind: 'folder' });
              }}
            >
              Reveal folder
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
      {folder.folders.length === 0 && folder.requests.length === 0 ? (
        <p className="runner-muted">
          This {kind} is empty. Save a request here, or move one in from another folder.
        </p>
      ) : (
        <table className="runner-run-table">
          <thead>
            <tr>
              {canWrite && (
                <th>
                  <span className="sr-only">Order</span>
                </th>
              )}
              <th>Name</th>
              <th>File</th>
              <th>Last run</th>
              {canWrite && <th>Move to</th>}
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {childFolders.map((child) => (
              <tr
                key={child.path}
                className={dropClass('folder', child.name)}
                {...dropProps('folder', child.name)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  openMenu(
                    { path: child.path, name: child.name, kind: 'folder' },
                    event.currentTarget,
                    {
                      x: event.clientX,
                      y: event.clientY,
                    },
                  );
                }}
              >
                {handle(
                  'folder',
                  child.name,
                  childFolders.map((item) => item.name),
                )}
                <td>
                  <button
                    type="button"
                    className="runner-run-open"
                    onClick={() => {
                      onOpenFolder(child.path);
                    }}
                  >
                    <span aria-hidden="true">▤</span>
                    <span>{child.name}</span>
                  </button>
                </td>
                <td className="runner-folder-file">{child.name}/</td>
                <td className="runner-muted">
                  {countRequests(child)} request{countRequests(child) === 1 ? '' : 's'}
                </td>
                {canWrite && <td />}
                {actions({ path: child.path, name: child.name, kind: 'folder' })}
              </tr>
            ))}
            {childRequests.map((summary) => {
              const result = lastResult(runs, summary.path);
              const classes = [
                result?.passed === false ? 'failed' : '',
                dropClass('request', summary.name) ?? '',
              ]
                .filter((item) => item !== '')
                .join(' ');
              return (
                <tr
                  key={summary.path}
                  className={classes === '' ? undefined : classes}
                  {...dropProps('request', summary.name)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    openMenu(
                      { path: summary.path, name: summary.name, kind: 'request' },
                      event.currentTarget,
                      { x: event.clientX, y: event.clientY },
                    );
                  }}
                >
                  {handle(
                    'request',
                    summary.name,
                    childRequests.map((item) => item.name),
                  )}
                  <td>
                    <button
                      type="button"
                      className="runner-run-open"
                      title={`Open ${summary.path}`}
                      onClick={() => {
                        onOpenRequest(summary.path);
                      }}
                    >
                      <span className={`runner-method m-${summary.method.toLowerCase()}`}>
                        {summary.method === 'DELETE' ? 'DEL' : summary.method}
                      </span>
                      <span>{summary.name}</span>
                    </button>
                  </td>
                  <td className="runner-folder-file">{summary.name}.json</td>
                  <td>
                    {result === undefined ? (
                      <span className="runner-muted">not run</span>
                    ) : result.status === undefined ? (
                      <span className="runner-run-bad">{result.error ?? 'failed'}</span>
                    ) : (
                      <span>
                        <span className={`runner-status ${statusTone(result.status)}`}>
                          {result.status}
                        </span>
                        {result.totalMs === undefined ? '' : ` · ${String(result.totalMs)} ms`}
                      </span>
                    )}
                  </td>
                  {canWrite && (
                    <td>
                      <select
                        aria-label={`Move ${summary.name} to`}
                        value=""
                        onChange={(event) => {
                          if (event.target.value !== '') move(summary.path, event.target.value);
                        }}
                      >
                        <option value="">Move to…</option>
                        {folders
                          .filter((path) => path !== folder.path)
                          .map((path) => (
                            <option key={path} value={path}>
                              {path}
                            </option>
                          ))}
                      </select>
                    </td>
                  )}
                  {actions({ path: summary.path, name: summary.name, kind: 'request' })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <FolderSettings
        key={settings === undefined ? 'loading' : settings.path}
        settings={settings}
        canWrite={canWrite}
        onSave={onSaveSettings}
      />
      {asking === 'folder' && (
        <NameDialog
          title={`New folder in ${folder.name}`}
          label="Name"
          initial=""
          taken={taken}
          confirmLabel="Create folder"
          onSubmit={onNewFolder}
          onClose={() => {
            setAsking(null);
          }}
        />
      )}
      {asking === 'rename' && (
        <NameDialog
          title={`Rename ${folder.name}`}
          label="Name"
          initial={folder.name}
          taken={siblings}
          confirmLabel="Rename"
          onSubmit={onRename}
          onClose={() => {
            setAsking(null);
          }}
        />
      )}
      <ContextMenu
        label={menu === null ? 'Actions' : `${menu.entry.name} actions`}
        position={menu?.position ?? null}
        returnFocus={menu?.returnFocus}
        onClose={() => {
          setMenu(null);
        }}
        items={menu === null ? [] : menuItems(menu.entry)}
      />
      <ConfirmDialog
        open={asking === 'delete'}
        title={`Delete ${folder.name}?`}
        description={
          total === 0 && folder.folders.length === 0
            ? `This deletes the empty ${kind} requests/${folder.path}/.`
            : `This deletes requests/${folder.path}/ and the ${String(total)} saved request${total === 1 ? '' : 's'} in it. Open tabs keep their edits as unsaved requests.`
        }
        confirmLabel={`Delete ${kind}`}
        cancelLabel="Cancel"
        danger
        onConfirm={remove}
        onCancel={() => {
          setAsking(null);
        }}
      />
    </section>
  );
}
