import { useEffect, useReducer, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { BackendStatus } from '../api/types';
import { EmptyState, SplitPane, ToastProvider, tabWiring, useToast } from '../components';
import { keys, useBackends } from '../hooks/lb';
import { useMe } from '../hooks/team';
import { NewBackendDialog } from '../shell/NewBackendDialog';
import { OpenExistingDialog } from '../shell/OpenExistingDialog';
import { Profile } from '../shell/Profile';
import { Home } from './Home';
import { BottomDrawer, Footer } from './Footer';
import { Header } from './Header';
import { studioText as text } from './labels';
import { HOME, createStoragePersistence, loadStudioState, projectReducer } from './projectStore';
import type { ProjectPersistence } from './projectStore';
import { RightBar } from './RightBar';
import { Sidebar } from './Sidebar';
import { installStudioShortcuts } from './shortcuts';
import { TitleBar } from './TitleBar';
import { Workbench } from './Workbench';
import './studio.css';

const localPersistence = createStoragePersistence();
export type StudioProps = Readonly<{
  persistence?: ProjectPersistence;
  onSearch?: () => void;
  qrSlot?: ReactNode;
}>;
export function Studio(props: StudioProps) {
  return (
    <ToastProvider label={text.notices} dismissLabel={text.dismiss}>
      <StudioFrame {...props} />
    </ToastProvider>
  );
}
function StudioFrame({ persistence = localPersistence, onSearch, qrSlot }: StudioProps) {
  const api = useApi();
  const queryClient = useQueryClient();
  const backends = useBackends();
  const me = useMe();
  const { addToast } = useToast();
  const [state, dispatch] = useReducer(projectReducer, persistence, (adapter) => ({
    ...loadStudioState(adapter),
    activeProject: HOME,
  }));
  const [dialog, setDialog] = useState<'create' | 'open' | 'profile' | null>(null);
  const [compact, setCompact] = useState(
    () =>
      typeof window.matchMedia !== 'undefined' && window.matchMedia('(max-width: 899px)').matches,
  );
  const [compactSidebar, setCompactSidebar] = useState(false);
  const [compactRight, setCompactRight] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  useEffect(() => {
    try {
      persistence.save(state);
    } catch {
      /* Custom persistence must also be non-blocking. */
    }
  }, [state, persistence]);
  useEffect(() => {
    if (typeof window.matchMedia === 'undefined') return;
    const media = window.matchMedia('(max-width: 899px)');
    const change = () => {
      setCompact(media.matches);
      setCompactSidebar(false);
      setCompactRight(false);
    };
    media.addEventListener('change', change);
    return () => {
      media.removeEventListener('change', change);
    };
  }, []);
  const list = backends.data ?? [];
  const backend = list.find((item) => item.path === state.activeProject);
  const project = state.activeProject === HOME ? undefined : state.projects[state.activeProject];
  const sidebarVisible = compact ? compactSidebar : (project?.sidebarVisible ?? false);
  const rightVisible = compact ? compactRight : (project?.rightVisible ?? false);
  const canCreate = api.team === null || me.data?.account.owner === true;
  const canManage = (path: string) =>
    api.team === null ||
    me.data?.account.owner === true ||
    (me.data?.memberships.some(
      (member) => member.backendId === path && atLeast(member.role, 'admin'),
    ) ??
      false);
  const activate = (path: string) => {
    dispatch({ type: 'open', path });
    requestAnimationFrame(() => {
      document.getElementById(tabWiring('projects', path).tabId)?.focus();
    });
  };
  const toggle = (panel: 'sidebar' | 'right' | 'drawer') => {
    if (!project) return;
    if (compact && panel === 'sidebar') {
      setCompactSidebar(!compactSidebar);
      return;
    }
    if (compact && panel === 'right') {
      setCompactRight(!compactRight);
      return;
    }
    dispatch({ type: 'toggle', path: state.activeProject, panel });
  };
  const search = () => {
    if (onSearch) onSearch();
    else addToast({ message: text.searchSoon });
  };
  const close = (ids: readonly string[]) => {
    const next = projectReducer(state, { type: 'close', ids });
    dispatch({ type: 'close', ids });
    if (ids.includes(state.activeProject))
      document.getElementById(tabWiring('projects', next.activeProject).tabId)?.focus();
  };
  useEffect(() =>
    installStudioShortcuts({
      projects: state.openProjects,
      activeProject: state.activeProject,
      activate: (path) => {
        dispatch({ type: 'activate', path });
        document.getElementById(tabWiring('projects', path).tabId)?.focus();
      },
      close: (path) => {
        close([path]);
      },
      toggle,
      search,
    }),
  );
  const opened = (value: BackendStatus) => {
    queryClient.setQueryData<BackendStatus[]>(keys.backends, (previous) => [
      ...(previous ?? []).filter((item) => item.path !== value.path),
      value,
    ]);
    setDialog(null);
    activate(value.path);
    void queryClient.invalidateQueries({ queryKey: keys.backends });
  };
  const openFolder = () => {
    if (api.capabilities.mode === 'web') {
      setDialog('open');
      return;
    }
    setOpenError(null);
    void api
      .openBackend()
      .then((value) => {
        if (value) opened(value);
      })
      .catch((error: unknown) => {
        setOpenError(error instanceof Error ? error.message : String(error));
      });
  };
  const body = (
    <>
      <main className="studio-main">
        {state.activeProject === HOME ? (
          <Home
            recent={state.recentProjects}
            onOpen={activate}
            onCreate={() => {
              setDialog('create');
            }}
            onOpenFolder={openFolder}
            onRemoved={(ids) => {
              dispatch({ type: 'remove', ids });
            }}
            canCreate={canCreate}
            canManage={canManage}
          />
        ) : backend && project ? (
          <Workbench
            backend={backend}
            project={project}
            onSection={(section) => {
              dispatch({ type: 'section', path: backend.path, section });
            }}
            onClose={(ids) => {
              const action = { type: 'closeTabs' as const, path: backend.path, ids };
              const next = projectReducer(state, action).projects[backend.path]?.section;
              dispatch(action);
              if (project.section && ids.includes(project.section) && next)
                document
                  .getElementById(tabWiring(`workbench-${backend.path}`, next).tabId)
                  ?.focus();
            }}
            onReorder={(ids) => {
              dispatch({ type: 'reorderTabs', path: backend.path, ids });
            }}
            onEnvironment={(value) => {
              dispatch({ type: 'environment', path: backend.path, value });
            }}
            onOpen={activate}
          />
        ) : (
          <EmptyState
            title={backends.isPending ? text.loading : text.unavailable}
            text={text.openHint}
            primaryAction={{
              label: text.home,
              onClick: () => {
                activate(HOME);
              },
            }}
          />
        )}
      </main>
    </>
  );
  const context = (
    <div className="studio-context-split" data-visible={Boolean(backend && rightVisible)}>
      <SplitPane
        label={text.contextWidth}
        size={project?.sizes.workbench ?? 78}
        minSize={50}
        maxSize={90}
        defaultSize={78}
        onChange={(value) => {
          dispatch({ type: 'size', path: state.activeProject, panel: 'workbench', value });
        }}
        first={body}
        second={
          <div hidden={!backend || !rightVisible}>
            {backend && project && (
              <RightBar
                backend={backend}
                panel={project.rightPanel}
                onPanel={(value) => {
                  dispatch({ type: 'rightPanel', path: backend.path, value });
                }}
              />
            )}
          </div>
        }
      />
    </div>
  );
  const workspace = (
    <div className="studio-sidebar-split" data-visible={Boolean(backend && sidebarVisible)}>
      <SplitPane
        label={text.sidebarWidth}
        size={project?.sizes.sidebar ?? 18}
        minSize={12}
        maxSize={40}
        defaultSize={18}
        onChange={(value) => {
          dispatch({ type: 'size', path: state.activeProject, panel: 'sidebar', value });
        }}
        first={
          <div hidden={!backend || !sidebarVisible}>
            {backend && project && (
              <Sidebar
                selected={project.section}
                collapsed={project.collapsedBands}
                onSelect={(section) => {
                  dispatch({ type: 'section', path: backend.path, section });
                }}
                onToggleBand={(band) => {
                  dispatch({ type: 'band', path: backend.path, band });
                }}
              />
            )}
          </div>
        }
        second={context}
      />
    </div>
  );
  const wiring = tabWiring('projects', state.activeProject);
  return (
    <div className="studio" data-compact={compact}>
      <header className="studio-banner" aria-label={text.banner}>
        <TitleBar
          openProjects={state.openProjects}
          activeProject={state.activeProject}
          backends={list}
          onActivate={(path) => {
            dispatch({ type: 'activate', path });
          }}
          onClose={close}
          onReorder={(ids) => {
            dispatch({ type: 'reorderProjects', ids });
          }}
          canCreate={canCreate}
          canManage={canManage}
          onSelect={activate}
          onCreate={() => {
            setDialog('create');
          }}
          onOpen={openFolder}
        />
        <Header
          backend={backend}
          backends={list}
          onSelect={activate}
          onBack={() => {
            dispatch({ type: 'history', path: state.activeProject, delta: -1 });
          }}
          onForward={() => {
            dispatch({ type: 'history', path: state.activeProject, delta: 1 });
          }}
          canBack={Boolean(project && project.historyIndex > 0)}
          canForward={Boolean(project && project.historyIndex < project.history.length - 1)}
          canManage={backend ? canManage(backend.path) : false}
          onSearch={search}
          qrSlot={qrSlot}
          settingsSlot={
            backend ? (
              <button
                type="button"
                aria-label={text.projectSettings}
                onClick={() => {
                  dispatch({ type: 'section', path: backend.path, section: 'settings' });
                }}
              >
                {text.settings}
              </button>
            ) : undefined
          }
          accountSlot={
            backend ? (
              <>
                {me.data && (
                  <button
                    type="button"
                    onClick={() => {
                      setDialog('profile');
                    }}
                  >
                    {text.account(me.data.account.email)}
                  </button>
                )}
                {api.session && (
                  <button
                    type="button"
                    onClick={() => {
                      void api.session?.logout().then(() => {
                        window.location.reload();
                      });
                    }}
                  >
                    {text.signOut}
                  </button>
                )}
              </>
            ) : undefined
          }
        />
      </header>
      {backends.isError && <p role="alert">{backends.error.message}</p>}
      {openError && <p role="alert">{openError}</p>}
      {state.openProjects
        .filter((path) => path !== state.activeProject)
        .map((path) => {
          const ids = tabWiring('projects', path);
          return (
            <div key={path} id={ids.panelId} role="tabpanel" aria-labelledby={ids.tabId} hidden />
          );
        })}
      <div
        className="studio-project-panel"
        id={wiring.panelId}
        role="tabpanel"
        aria-labelledby={wiring.tabId}
        tabIndex={0}
      >
        <div className="studio-drawer-split" data-visible={Boolean(project?.drawer)}>
          <SplitPane
            label={text.drawerHeight}
            orientation="vertical"
            size={project?.sizes.drawer ?? 72}
            minSize={35}
            maxSize={90}
            defaultSize={72}
            onChange={(value) => {
              dispatch({ type: 'size', path: state.activeProject, panel: 'drawer', value });
            }}
            first={workspace}
            second={
              <div hidden={!project?.drawer}>
                {project?.drawer && (
                  <BottomDrawer
                    drawer={project.drawer}
                    onClose={() => {
                      toggle('drawer');
                    }}
                  />
                )}
              </div>
            }
          />
        </div>
      </div>
      <Footer
        backend={backend}
        project={project ? { ...project, sidebarVisible, rightVisible } : undefined}
        onDrawer={(value) => {
          dispatch({ type: 'drawer', path: state.activeProject, value });
        }}
        onToggle={toggle}
      />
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
    </div>
  );
}
