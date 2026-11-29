import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import {
  ConfirmDialog,
  ContextMenu,
  EmptyState,
  ListBox,
  ListRow,
  StatusChip,
  emptySelection,
  selectionMenuItems,
  useSelection,
  useToast,
} from '../components';
import type { RowMenuRequest, SelectionAction } from '../components';
import { keys, useBackends } from '../hooks/lb';
import { homeText as text } from './homeText';
import { useEngineActions } from './useEngineActions';
import './home.css';

export type HomeProps = Readonly<{
  onOpen: (path: string) => void;
  onCreate: () => void;
  onOpenFolder: () => void;
  onRemoved: (paths: readonly string[]) => void;
  recent: readonly string[];
  canCreate: boolean;
  canManage: (path: string) => boolean;
}>;
export function Home({
  onOpen,
  onCreate,
  onOpenFolder,
  onRemoved,
  recent,
  canCreate,
  canManage,
}: HomeProps) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const backends = useBackends();
  const list = backends.data ?? [];
  const ids = list.map((item) => item.path);
  const [value, setValue] = useState(emptySelection);
  const selection = useSelection({ ids, value, onChange: setValue });
  const [menu, setMenu] = useState<RowMenuRequest | null>(null);
  const [removing, setRemoving] = useState<readonly string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const engine = useEngineActions();
  const simulators = useQuery({
    queryKey: ['studio', 'simulators'],
    queryFn: () => api.listSimulators(),
    enabled: api.capabilities.mode === 'desktop',
    refetchInterval: 10000,
  });
  const notifyError = (error: unknown) => {
    addToast({ message: error instanceof Error ? error.message : String(error), tone: 'error' });
  };
  const remove = useMutation({
    mutationFn: async (paths: readonly string[]) => {
      const removed: string[] = [];
      const failures: unknown[] = [];
      for (const path of paths) {
        try {
          await api.removeBackend(path);
          removed.push(path);
          queryClient.setQueryData<BackendStatus[]>(keys.backends, (previous) =>
            previous?.filter((item) => item.path !== path),
          );
        } catch (error) {
          failures.push(error);
        }
      }
      onRemoved(removed);
      setRemoving([]);
      selection.clear();
      await queryClient.invalidateQueries({ queryKey: keys.backends });
      requestAnimationFrame(() => {
        (
          root.current?.querySelector<HTMLElement>('[role="option"]') ??
          root.current?.querySelector<HTMLElement>('[data-home-create]') ??
          root.current
        )?.focus();
      });
      failures.forEach(notifyError);
    },
  });
  const busy = engine.isPending || remove.isPending;
  const run = (kind: 'start' | 'stop', paths: readonly string[]) => {
    engine.mutate({ kind, paths }, { onError: notifyError });
  };
  function actions(paths: readonly string[]): readonly SelectionAction[] {
    const selected = list.filter((item) => paths.includes(item.path));
    const reason = busy ? text.busy : !selected.length ? text.selectHint : undefined;
    const manageReason = reason ?? (paths.every(canManage) ? undefined : text.permission);
    return [
      {
        id: 'open',
        label: text.open,
        disabledReason: reason,
        onSelect: (paths) => {
          paths.forEach(onOpen);
        },
      },
      {
        id: 'start',
        label: text.start,
        disabledReason:
          manageReason ??
          (selected.some((item) => item.state === 'stopped' || item.state === 'error')
            ? undefined
            : text.cannotStart),
        onSelect: (paths) => {
          run(
            'start',
            paths.filter((path) =>
              list.some(
                (item) =>
                  item.path === path && (item.state === 'stopped' || item.state === 'error'),
              ),
            ),
          );
        },
      },
      {
        id: 'stop',
        label: text.stop,
        disabledReason:
          manageReason ??
          (selected.some((item) => item.state === 'running') ? undefined : text.cannotStop),
        onSelect: (paths) => {
          run(
            'stop',
            paths.filter((path) =>
              list.some((item) => item.path === path && item.state === 'running'),
            ),
          );
        },
      },
      ...(api.capabilities.mode === 'desktop' && api.capabilities.reveal
        ? [
            {
              id: 'reveal',
              label: text.reveal,
              disabledReason: reason,
              onSelect: (paths: readonly string[]) => {
                paths.forEach((path) => {
                  void api.reveal(path, 'folder').catch(notifyError);
                });
              },
            },
          ]
        : []),
      {
        id: 'remove',
        label: text.remove,
        danger: true,
        disabledReason: manageReason,
        onSelect: (paths) => {
          setRemoving(paths);
        },
      },
    ];
  }
  const running = list.filter((item) => item.state === 'running');
  const recentProjects = recent.flatMap((path) => list.find((item) => item.path === path) ?? []);
  const first = list[0];
  const opened = recentProjects.length > 0;
  const progress = Number(Boolean(first)) + Number(running.length > 0) + Number(opened);
  return (
    <div className="studio-home-page" ref={root} tabIndex={-1}>
      <h1>{text.title}</h1>
      <section aria-labelledby="home-projects">
        <div className="studio-home-heading">
          <h2 id="home-projects">{text.projects}</h2>
          {canCreate && (
            <div>
              <button data-home-create type="button" onClick={onCreate}>
                {text.create}
              </button>
              <button type="button" onClick={onOpenFolder}>
                {api.capabilities.mode === 'desktop' && api.capabilities.folderPicker
                  ? text.folder
                  : text.openProject}
              </button>
            </div>
          )}
        </div>
        {backends.isPending ? (
          <p role="status">{text.loading}</p>
        ) : backends.isError ? (
          <p role="alert">{backends.error.message}</p>
        ) : list.length === 0 ? (
          <EmptyState
            title={text.emptyProjects}
            text={text.emptyHint}
            primaryAction={canCreate ? { label: text.create, onClick: onCreate } : undefined}
          />
        ) : (
          <>
            <div className="studio-home-toolbar" role="toolbar" aria-label={text.actions}>
              {actions(selection.selected).map((action) => (
                <button
                  key={action.id}
                  type="button"
                  disabled={Boolean(action.disabledReason)}
                  title={action.disabledReason}
                  onClick={() => {
                    action.onSelect(selection.selected);
                  }}
                >
                  {action.label}
                </button>
              ))}
            </div>
            <ListBox label={text.projects} ids={ids}>
              {list.map((item) => (
                <div
                  key={item.path}
                  onDoubleClick={(event) => {
                    if ((event.target as Element).closest('[role="option"]')) onOpen(item.path);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      (event.target as Element).closest('[role="option"]')
                    ) {
                      event.preventDefault();
                      onOpen(item.path);
                    }
                  }}
                >
                  <ListRow
                    id={item.path}
                    title={item.name}
                    subtitle={item.path}
                    menuLabel={text.menu(item.name)}
                    selection={selection}
                    onMenu={setMenu}
                    status={
                      <>
                        <code>{item.port === null ? text.noPort : `:${item.port}`}</code>
                        <StatusChip
                          tone={
                            item.state === 'running'
                              ? 'ok'
                              : item.state === 'error'
                                ? 'bad'
                                : 'neutral'
                          }
                          icon={item.state === 'running' ? '●' : '○'}
                          text={text.states[item.state]}
                        />
                      </>
                    }
                  />
                </div>
              ))}
            </ListBox>
          </>
        )}
      </section>
      <section aria-labelledby="home-devices">
        <h2 id="home-devices">{text.devices}</h2>
        {simulators.isError && <p role="alert">{simulators.error.message}</p>}
        {simulators.isPending && api.capabilities.mode === 'desktop' ? (
          <p role="status">{text.loading}</p>
        ) : (simulators.data ?? []).length ? (
          <ul>
            {simulators.data?.map((device) => (
              <li key={device.udid}>
                <strong>{device.name}</strong>
                <span>{device.runtime}</span>
                <span>{text.stateUnavailable}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={text.addDevice}
            text={api.capabilities.mode === 'web' ? text.webDeviceHint : text.deviceHint}
          />
        )}
        <p className="studio-home-hint">{text.laterDevices}</p>
      </section>
      <section aria-labelledby="home-running">
        <h2 id="home-running">{text.running}</h2>
        {running.length ? (
          <ul>
            {running.map((item) => {
              const url =
                item.scheme && item.port !== null
                  ? `${item.scheme}://localhost:${item.port}`
                  : null;
              return (
                <li key={item.path}>
                  <strong>{item.name}</strong>
                  <code>{url ?? text.urlUnavailable}</code>
                  <button
                    type="button"
                    aria-label={text.copyNamed(item.name)}
                    disabled={!url}
                    onClick={() => {
                      if (url)
                        void Promise.resolve()
                          .then(() => navigator.clipboard.writeText(url))
                          .then(() => {
                            addToast({ message: text.copied });
                          })
                          .catch(notifyError);
                    }}
                  >
                    {text.copy}
                  </button>
                  <button
                    type="button"
                    aria-label={text.stopNamed(item.name)}
                    disabled={busy || !canManage(item.path)}
                    onClick={() => {
                      run('stop', [item.path]);
                    }}
                  >
                    {text.stop}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title={text.noRunning} text={text.runningHint} />
        )}
      </section>
      <section aria-labelledby="home-guide" className="studio-home-guide">
        <h2 id="home-guide">{text.guide}</h2>
        <p role="status">{text.progress(progress)}</p>
        {/* T17.J4 extension point: replace these three state-derived steps with grouped usage checklists. */}
        <ul>
          {[
            {
              label: text.createStep,
              done: Boolean(first),
              disabled: !canCreate,
              action: onCreate,
            },
            {
              label: text.startStep,
              done: running.length > 0,
              disabled:
                !first ||
                busy ||
                !canManage(first.path) ||
                first.state === 'starting' ||
                first.state === 'running',
              action: () => {
                if (first) run('start', [first.path]);
              },
            },
            {
              label: text.openStep,
              done: opened,
              disabled: !first,
              action: () => {
                if (first) onOpen(first.path);
              },
            },
          ].map((step) => (
            <li key={step.label}>
              <span aria-hidden="true">{step.done ? '✓' : '○'}</span>
              <button type="button" disabled={step.disabled} onClick={step.action}>
                {step.label}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="home-recent">
        <h2 id="home-recent">{text.recent}</h2>
        {recentProjects.length ? (
          <ul>
            {recentProjects.map((item) => (
              <li key={item.path}>
                <button
                  type="button"
                  aria-label={text.openNamed(item.name)}
                  onClick={() => {
                    onOpen(item.path);
                  }}
                >
                  {item.name}
                </button>
                <span>{item.path}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{text.noRecent}</p>
        )}
      </section>
      <ContextMenu
        label={text.actions}
        position={menu?.position ?? null}
        returnFocus={menu?.returnFocus}
        onClose={() => {
          setMenu(null);
        }}
        items={selectionMenuItems(actions(menu?.selected ?? []), menu?.selected ?? [])}
      />
      <ConfirmDialog
        open={removing.length > 0}
        title={text.removeTitle}
        description={text.removeHint}
        confirmLabel={text.remove}
        cancelLabel={text.cancel}
        danger
        onCancel={() => {
          if (!remove.isPending) setRemoving([]);
        }}
        onConfirm={() => {
          if (!busy) remove.mutate(removing);
        }}
      />
    </div>
  );
}
