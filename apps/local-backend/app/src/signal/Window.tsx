import { useEffect, useReducer, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import { atLeast, type Role } from '../api/team';
import type { BackendStatus } from '../api/types';
import { ConfirmDialog, ToastProvider, useToast } from '../components';
import { CommandPalette } from '../commands/CommandPalette';
import { MenuBar } from '../commands/MenuBar';
import { buildMenu, menuCommandIds } from '../commands/menu';
import { createRegistry, executeCommand, LATER, type CommandContext } from '../commands/registry';
import { useNativeMenu } from '../commands/useNativeMenu';
import { useShortcuts } from '../commands/useShortcuts';
import { useStudioTheme } from '../commands/useStudioTheme';
import { keys, useBackends } from '../hooks/lb';
import { RoleProvider, useMe } from '../hooks/team';
import { useEngineActions } from '../hooks/useEngineActions';
import { backendRenderers } from '../shell/BackendView';
import { NewBackendDialog } from '../shell/NewBackendDialog';
import { OpenExistingDialog } from '../shell/OpenExistingDialog';
import { Profile } from '../shell/Profile';
import { TeamTab } from '../tabs/Team';
import { Home } from './Home';
import { ConnectSheet } from './ConnectSheet';
import { Sidebar } from './Sidebar';
import { Toolbar } from './Toolbar';
import { available, PLACE_RENDERERS } from './places';
import { isPlace, loadSignalState, saveSignalState, signalReducer } from './signalStore';
import './signal.css';

export function Window() {
  return (
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <SignalWindow />
    </ToastProvider>
  );
}
function SignalWindow() {
  const api = useApi();
  const queries = useQueryClient();
  const backends = useBackends();
  const me = useMe();
  const engine = useEngineActions();
  const { addToast } = useToast();
  const theme = useStudioTheme();
  const [state, dispatch] = useReducer(signalReducer, undefined, () => loadSignalState());
  const [dialog, setDialog] = useState<'create' | 'open' | 'profile' | null>(null);
  const [connecting, setConnecting] = useState<BackendStatus | null>(null);
  const [removing, setRemoving] = useState<BackendStatus | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);
  const [palette, setPalette] = useState<'search' | 'commands' | null>(null);
  const [narrow, setNarrow] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 959px)').matches,
  );
  const sidebarVisible = state.sidebarVisible ?? !narrow;
  const list = backends.data ?? [];
  const route = state.route;
  const backend = route.kind === 'place' ? list.find((b) => b.path === route.backend) : undefined;
  const canCreate = api.team === null || me.data?.account.owner === true;
  const roleFor = (path: string): Role =>
    api.team === null || me.data?.account.owner
      ? 'owner'
      : (me.data?.memberships.find((m) => m.backendId === path)?.role ?? 'viewer');
  const canManage = (path: string) => atLeast(roleFor(path), 'admin');
  const report = (error: unknown) => {
    addToast({ message: error instanceof Error ? error.message : String(error), tone: 'error' });
  };
  const toggle = () => {
    dispatch({ type: 'toggleSidebar', automaticVisible: !narrow });
  };
  useEffect(() => {
    saveSignalState(state);
  }, [state]);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const media = matchMedia('(max-width: 959px)');
    const change = () => {
      setNarrow(media.matches);
    };
    media.addEventListener('change', change);
    return () => {
      media.removeEventListener('change', change);
    };
  }, []);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')
      )
        return;
      if (event.ctrlKey && event.metaKey && !event.shiftKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        dispatch({ type: 'toggleSidebar', automaticVisible: !narrow });
      }
    };
    document.addEventListener('keydown', shortcut, true);
    return () => {
      document.removeEventListener('keydown', shortcut, true);
    };
  }, [narrow]);
  const open = (path: string) => {
    dispatch({ type: 'open', backend: path });
  };
  const opened = (value: BackendStatus) => {
    queries.setQueryData<BackendStatus[]>(keys.backends, (previous) => [
      ...(previous ?? []).filter((b) => b.path !== value.path),
      value,
    ]);
    setDialog(null);
    open(value.path);
    void queries.invalidateQueries({ queryKey: keys.backends });
  };
  const openFolder = () => {
    if (api.capabilities.mode === 'web') {
      setDialog('open');
      return;
    }
    void api
      .openBackend()
      .then((value) => {
        if (value) opened(value);
      })
      .catch(report);
  };
  const context: CommandContext = {
    activeProject: backend?.path ?? 'studio://home',
    projects: list.map((b) => b.path),
    running: backend?.state === 'running',
    starting: backend?.state === 'starting',
    busy: engine.isPending,
    canCreate,
    canManage: backend ? canManage(backend.path) : false,
    hasProject: Boolean(backend),
    hasDocs: true,
    desktop: api.capabilities.mode === 'desktop',
    modalOpen: dialog !== null || connecting !== null || removing !== null,
    selectionCount: 0,
    tabKind: backend ? 'section' : 'home',
  };
  // C11 replaces the legacy registry; expose only actions supported by this shell.
  const commands = createRegistry(
    {
      create: () => {
        setDialog('create');
      },
      open: openFolder,
      close: () => {
        dispatch({ type: 'home' });
      },
      start: () => {
        if (backend) engine.mutate({ kind: 'start', paths: [backend.path] });
      },
      stop: () => {
        if (backend) engine.mutate({ kind: 'stop', paths: [backend.path] });
      },
      reload: () => queries.invalidateQueries(),
      activate: (path) => {
        if (path === 'studio://home') dispatch({ type: 'home' });
        else open(path);
      },
      section: (section) => {
        if (isPlace(section)) dispatch({ type: 'place', place: section });
      },
      toggle: (panel) => {
        if (panel === 'sidebar') toggle();
      },
      theme: theme.setTheme,
      search: () => {
        setPalette('search');
      },
      palette: () => {
        setPalette('commands');
      },
      shortcuts: () => undefined,
      docs: () => {
        if (backend) return api.openDocs(backend.path, 'swagger');
      },
    },
    list,
  ).filter((command) => {
    if (
      command.disabledReason === LATER ||
      ['layout.right', 'layout.drawer', 'tab.close', 'shortcuts'].includes(command.id)
    )
      return false;
    if (
      command.id === 'project.settings' &&
      backend &&
      !available('settings', backend, roleFor(backend.path))
    )
      return false;
    if (!command.id.startsWith('section:')) return true;
    const destination = command.id.slice(8);
    return (
      backend && isPlace(destination) && available(destination, backend, roleFor(backend.path))
    );
  });
  const run = (id: string) => {
    void executeCommand(commands, id, context).catch(report);
  };
  const menu = buildMenu(commands, context);
  const nativeReady = useNativeMenu(api, menu, run, report);
  useShortcuts(commands, run, nativeReady ? menuCommandIds(menu) : undefined);
  const place =
    route.kind === 'place' && backend && available(route.place, backend, roleFor(backend.path))
      ? route.place
      : 'endpoints';
  const connectBackend = connecting
    ? (list.find((b) => b.path === connecting.path) ?? connecting)
    : null;
  async function remove() {
    if (!removing || removingBusy) return;
    setRemovingBusy(true);
    try {
      await api.removeBackend(removing.path);
      dispatch({ type: 'forget', backend: removing.path });
      queries.setQueryData<BackendStatus[]>(keys.backends, (previous) =>
        previous?.filter((b) => b.path !== removing.path),
      );
      setRemoving(null);
      await queries.invalidateQueries({ queryKey: keys.backends });
    } catch (error) {
      report(error);
    } finally {
      setRemovingBusy(false);
    }
  }
  return (
    <div className="signal-app">
      {api.capabilities.mode === 'web' && <MenuBar model={menu} onRun={run} />}
      <div className="signal-window" data-sidebar={sidebarVisible}>
        <Sidebar
          state={{ ...state, route: route.kind === 'place' ? { ...route, place } : route }}
          dispatch={dispatch}
          backends={list}
          roleFor={roleFor}
          canCreate={canCreate}
          onCreate={() => {
            setDialog('create');
          }}
          onConnect={setConnecting}
          onForget={setRemoving}
        />
        <div className="signal-main">
          <Toolbar
            backend={backend}
            place={place}
            backends={list}
            canCreate={canCreate}
            canManage={backend ? canManage(backend.path) : false}
            onToggle={toggle}
            onCreate={() => {
              setDialog('create');
            }}
            onOpenFolder={openFolder}
            onConnect={() => {
              if (backend) setConnecting(backend);
            }}
            onSearch={() => {
              setPalette('search');
            }}
          />
          {backend && backend.state !== 'running' && (
            <div
              className={`signal-notice ${backend.state}`}
              role={backend.state === 'error' ? 'alert' : 'status'}
              aria-label="Backend status"
            >
              {backend.state === 'stopped' ? (
                <>
                  <p>
                    {backend.name} is not responding to requests. You can still edit endpoints and
                    settings.
                  </p>
                  <button
                    type="button"
                    disabled={!canManage(backend.path) || engine.isPending}
                    onClick={() => {
                      engine.mutate({ kind: 'start', paths: [backend.path] });
                    }}
                  >
                    Start {backend.name}
                  </button>
                </>
              ) : backend.state === 'error' ? (
                <>
                  <p>{backend.error ?? `${backend.name} could not start.`}</p>
                  {canManage(backend.path) && (
                    <button
                      type="button"
                      onClick={() => {
                        dispatch({ type: 'place', place: 'settings' });
                      }}
                    >
                      Change port
                    </button>
                  )}
                </>
              ) : (
                <p>Starting {backend.name}…</p>
              )}
            </div>
          )}
          {backends.isError && <p role="alert">{backends.error.message}</p>}
          {engine.error && <p role="alert">{engine.error.message}</p>}
          <main className="signal-page">
            {route.kind === 'home' ? (
              <Home
                onOpen={open}
                onCreate={() => {
                  setDialog('create');
                }}
                onOpenFolder={openFolder}
                onForget={setRemoving}
                recent={state.recentBackends}
                canCreate={canCreate}
                canManage={canManage}
              />
            ) : backend ? (
              <RoleProvider role={roleFor(backend.path)}>
                <div className="signal-place">
                  {place !== 'requests' && backendRenderers(open)[PLACE_RENDERERS[place]](backend)}
                  {place === 'settings' && api.team !== null && canManage(backend.path) && (
                    <section aria-label="Team">
                      <h2>Team</h2>
                      {backend.state === 'running' && <TeamTab backend={backend.path} />}
                    </section>
                  )}
                </div>
              </RoleProvider>
            ) : (
              <div className="signal-empty">
                <p>
                  {backends.isPending
                    ? 'Loading backend…'
                    : 'This backend is no longer in the list.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'home' });
                  }}
                >
                  Home
                </button>
              </div>
            )}
          </main>
          {me.data && (
            <div className="signal-account">
              <button
                type="button"
                onClick={() => {
                  setDialog('profile');
                }}
              >
                {me.data.account.email}
              </button>
              {api.session && (
                <button
                  type="button"
                  onClick={() => {
                    void api.session
                      ?.logout()
                      .then(() => {
                        window.location.reload();
                      })
                      .catch(report);
                  }}
                >
                  Sign out
                </button>
              )}
            </div>
          )}
        </div>
        {palette && (
          <CommandPalette
            mode={palette}
            commands={commands}
            context={context}
            onClose={() => {
              setPalette(null);
            }}
            onRun={run}
          />
        )}
        {dialog === 'create' && (
          <NewBackendDialog
            onClose={() => {
              setDialog(null);
            }}
            onCreated={opened}
          />
        )}
        {dialog === 'open' && (
          <OpenExistingDialog
            onClose={() => {
              setDialog(null);
            }}
            onOpened={opened}
          />
        )}
        {dialog === 'profile' && (
          <Profile
            onClose={() => {
              setDialog(null);
            }}
          />
        )}
        {connectBackend && (
          <ConnectSheet
            backend={connectBackend}
            onClose={() => {
              setConnecting(null);
            }}
          />
        )}
        <ConfirmDialog
          open={removing !== null}
          title="Remove backend from list?"
          description="The backend folder and its data stay on disk. You can open it again."
          confirmLabel="Remove"
          cancelLabel="Cancel"
          onCancel={() => {
            if (!removingBusy) setRemoving(null);
          }}
          onConfirm={() => {
            void remove();
          }}
        />
      </div>
    </div>
  );
}
