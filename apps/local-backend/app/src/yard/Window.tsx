import { requestEnvironmentMenu } from '../requests/EnvironmentMenu';
import { GuideContext } from '../guide/context';
import { GuidePanel } from '../guide/GuidePanel';
import type { ShowTarget } from '../guide/checklist';
import { tourById, tourFor, type TourDef } from '../guide/tours';
import { HelpSheet } from '../guide/HelpSheet';
import { useTips } from '../guide/Tip';
import { pageFor, type GuideScreen } from '../guide';
import { lazy, Suspense, useEffect, useReducer, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import { atLeast, type Role } from '../api/team';
import type { BackendStatus } from '../api/types';
import { ConfirmDialog, ToastProvider, useToast } from '../components';
import { CommandPalette } from '../commands/CommandPalette';
import { buildMenu, menuCommandIds } from '../commands/menu';
import { createRegistry, currentPlatform, executeCommand, type CommandContext } from '../commands/registry';
import { useNativeMenu } from '../commands/useNativeMenu';
import { useShortcuts } from '../commands/useShortcuts';
import { useAppearance } from '../commands/useAppearance';
import { keys, useBackends } from '../hooks/lb';
import { RoleProvider, useMe } from '../hooks/team';
import { useEngineActions } from '../hooks/useEngineActions';
import { NewBackendDialog } from '../shell/NewBackendDialog';
import { OpenExistingDialog } from '../shell/OpenExistingDialog';
import { Profile } from '../shell/Profile';
import type { SectionId } from '../settings/SettingsPage';
import { AgentsScreen } from './AgentsScreen';
import { BackendOnly } from './BackendOnly';
import { Home } from './Home';
import { Rail } from './Rail';
import { ConnectSheet } from './ConnectSheet';
import { ShareDialog } from '../share/ShareDialog';
import { ShareScreen } from '../share/ShareScreen';
import { canShare } from '../share/useShare';
import { ShortcutsSheet } from './ShortcutsSheet';
import { SimulationNotice } from './SimulationNotice';
import { Sidebar } from './Sidebar';
import { Toolbar } from './Toolbar';
import { UsePort } from './UsePort';
import { TrustNotice } from './TrustNotice';
import {
  AREA_ABOUT,
  AREA_NAMES,
  canEditSettings,
  PLACE_GUIDE,
  PLACE_NAMES,
  type RailId,
} from './places';
import { loadSignalState, PLACES, saveSignalState, signalReducer, type Place } from './signalStore';
import { Skeleton } from '../ui/Skeleton';

/** Requests is the largest place, so it loads when first opened and keeps the entry chunk small. */
const RequestsScreen = lazy(() => import('../requests/RequestsScreen').then((module) => ({ default: module.RequestsScreen })));
// Each place loads when it first opens, so the first download stays small (AC-LP-6).
const MocksScreen = lazy(() => import('../mocks/MocksScreen').then((module) => ({ default: module.MocksScreen })));
/** What each place's first-load skeleton looks like. */
const PLACE_SKELETONS: Record<Place, 'list' | 'table' | 'settings'> = { mocks: 'list', content: 'list', runner: 'list', traffic: 'table', settings: 'settings' };
const ContentPlace = lazy(() => import('../content/ContentPlace').then((module) => ({ default: module.ContentPlace })));
const TrafficScreen = lazy(() => import('../traffic/TrafficScreen').then((module) => ({ default: module.TrafficScreen })));
const SettingsPage = lazy(() => import('../settings/SettingsPage').then((module) => ({ default: module.SettingsPage })));

/** What's new loads on its own chunk; it has nothing to draw on most launches. */
const Tour = lazy(() => import('../guide/Tour').then((module) => ({ default: module.Tour })));
const WhatsNew = lazy(() => import('../guide/WhatsNew').then((module) => ({ default: module.WhatsNew })));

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
  const theme = useAppearance();
  const [state, dispatch] = useReducer(signalReducer, undefined, () => loadSignalState());
  const [dialog, setDialog] = useState<'create' | 'open' | 'profile' | null>(null);
  const [connecting, setConnecting] = useState<BackendStatus | null>(null);
  const [sharing, setSharing] = useState<BackendStatus | null>(null);
  /** Mocks' routes column, folded with the sidebar shortcut inside Mocks (UX-11). */
  const [routesHidden, setRoutesHidden] = useState(false);
  /** The table a Mocks route asked Content to open ("Fields from …"), until the rail is used. */
  const [contentTable, setContentTable] = useState<Readonly<{ backend: string; name: string }> | null>(null);
  const [removing, setRemoving] = useState<BackendStatus | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);
  const [helpPage, setHelpPage] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [tour, setTour] = useState<TourDef | null>(null);
  const [guidePick, setGuidePick] = useState<Readonly<{ page: string; screen: GuideScreen }> | null>(null);
  const tips = useTips();
  const [shortcuts, setShortcuts] = useState(false);
  const [palette, setPalette] = useState<'search' | 'commands' | null>(null);
  /** A section Settings should open (the simulation notice's Open Simulate), until the place or backend changes. */
  const [settingsRequest, setSettingsRequest] = useState<{ backend: string; section: SectionId; seq: number } | null>(null);
  const [narrow, setNarrow] = useState(
    () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 959px)').matches,
  );
  /** The Backends column belongs to Home only (UX-1); inside a backend the title bar's crumb switches backends. */
  const sidebarVisible = state.route.kind === 'home' && (state.sidebarVisible ?? !narrow);
  const list = backends.data ?? [];
  const route = state.route;
  const backend = route.kind === 'place' ? list.find((b) => b.path === route.backend) : undefined;
  const canCreate = api.team === null || me.data?.account.owner === true;
  if (settingsRequest !== null && !(route.kind === 'place' && route.place === 'settings' && route.backend === settingsRequest.backend)) setSettingsRequest(null);
  const roleFor = (path: string): Role =>
    api.team === null || me.data?.account.owner
      ? 'owner'
      : (me.data?.memberships.find((m) => m.backendId === path)?.role ?? 'viewer');
  const canManage = (path: string) => atLeast(roleFor(path), 'admin');
  const report = (error: unknown) => {
    addToast({ message: error instanceof Error ? error.message : String(error), tone: 'error' });
  };
  const toggle = () => {
    // Inside Mocks there is no Backends column; the same shortcut folds the routes column (UX-11).
    if (state.route.kind === 'place' && state.route.place === 'mocks') {
      setRoutesHidden((hidden) => !hidden);
      return;
    }
    if (sidebarVisible && document.activeElement?.closest('#signal-backends'))
      document.getElementById('signal-sidebar-toggle')?.focus();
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
  const open = (path: string, place?: Place) => {
    dispatch({ type: 'open', backend: path, place });
  };
  /** Mocks, Content and Requests belong to a backend: the open one, else the last one used, else the first in the list. */
  const select = (id: RailId) => {
    setContentTable(null);
    if (id === 'home') {
      dispatch({ type: 'home' });
      return;
    }
    if (id === 'mocks' || id === 'content' || id === 'requests') {
      const place: Place = id === 'requests' ? 'runner' : id;
      const target =
        backend?.path ??
        state.recentBackends.find((path) => list.some((b) => b.path === path)) ??
        list[0]?.path;
      dispatch(target ? { type: 'open', backend: target, place } : { type: 'home' });
      return;
    }
    dispatch({ type: 'area', area: id });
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
  const helpScreen: GuideScreen = connecting
    ? 'connect'
    : route.kind !== 'place' || !backend
      ? 'home'
      : PLACE_GUIDE[route.place];
  /** Help from inside Connect stays a dialog over it; everywhere else pages open in the Guide panel. */
  const showGuide = (page: string) => {
    if (connecting) {
      setHelpPage(page);
      return;
    }
    setGuidePick({ page, screen: helpScreen });
    setGuideOpen(true);
  };
  /** A tour runs where it belongs (J5): on Home, in an area, or in a place of the backend Show me would pick. */
  const startTour = (found: TourDef, target: string | undefined) => {
    if (found.home) dispatch({ type: 'home' });
    else if (found.area) dispatch({ type: 'area', area: found.area });
    else if (found.place && target) open(target, found.place);
    setGuideOpen(false);
    setTour(found);
  };
  /** "Show me" from Get started: the place (on the backend select() would pick) or area, with its guide page beside it. */
  const showMe = ({ page, place, area }: ShowTarget) => {
    const target = backend?.path ?? state.recentBackends.find((path) => list.some((b) => b.path === path)) ?? list[0]?.path;
    const found = tourFor(page);
    if (found) {
      startTour(found, target);
      return;
    }
    if (area) dispatch({ type: 'area', area });
    else if (place && target) open(target, place);
    setGuidePick({ page, screen: place && target ? PLACE_GUIDE[place] : 'home' });
    setGuideOpen(true);
  };
  const toggleGuide = () => {
    if (connecting) {
      setHelpPage(pageFor('connect')?.id ?? 'connect');
      return;
    }
    setGuidePick(null);
    setGuideOpen((value) => !value);
  };
  const context: CommandContext = {
    platform: currentPlatform(),
    name: backend?.name ?? '',
    anyRunning: list.some((b) => b.state === 'running' && canManage(b.path)),
    availablePlaces: backend ? PLACES : [],
    running: backend?.state === 'running',
    starting: backend?.state === 'starting',
    busy: engine.isPending,
    canCreate,
    canManage: backend ? canManage(backend.path) : false,
    hasProject: Boolean(backend),
    hasDocs: true,
    desktop: api.capabilities.mode === 'desktop',
    modalOpen: dialog !== null || connecting !== null || sharing !== null || removing !== null || shortcuts || helpPage !== null,
    helpAvailable: connecting !== null && helpPage === null,
    tipsEnabled: tips.enabled,
    canShare: canShare(api),
  };
  const commands = createRegistry(
    {
      create: () => {
        setDialog('create');
      },
      open: openFolder,
      home: () => {
        dispatch({ type: 'home' });
      },
      start: () => {
        if (backend) engine.mutate({ kind: 'start', paths: [backend.path] });
      },
      stop: () => {
        if (backend) engine.mutate({ kind: 'stop', paths: [backend.path] });
      },
      restart: async () => {
        if (!backend) return;
        await engine.mutateAsync({ kind: 'stop', paths: [backend.path] });
        await engine.mutateAsync({ kind: 'start', paths: [backend.path] });
      },
      connect: () => {
        if (backend) setConnecting(backend);
      },
      share: () => {
        if (backend) setSharing(backend);
      },
      copyAddress: async () => {
        if (backend)
          await navigator.clipboard.writeText(
            api.team !== null
              ? `${me.data?.publicOrigin ?? window.location.origin}/b/${backend.path}`
              : `${backend.scheme}://localhost:${backend.port}`,
          );
      },
      reveal: async () => {
        if (backend) await api.reveal(backend.path, 'folder');
      },
      stopAll: () => {
        engine.mutate({
          kind: 'stop',
          paths: list.filter((b) => b.state === 'running' && canManage(b.path)).map((b) => b.path),
        });
      },
      // ⌘K's Open <backend> switches like the title bar crumb: it keeps the place you are in (UX-1).
      activate: (path) => {
        open(path, route.kind === 'place' ? route.place : undefined);
      },
      place: (place) => {
        dispatch({ type: 'place', place });
      },
      area: (area) => {
        dispatch({ type: 'area', area });
      },
      toggleSidebar: toggle,
      environment: () => {
        dispatch({ type: 'place', place: 'runner' });
        requestEnvironmentMenu();
      },
      theme: theme.setTheme,
      search: () => {
        setPalette('search');
      },
      help: toggleGuide,
      tips: () => {
        tips.setEnabled(!tips.enabled);
      },
      resetGuide: tips.reset,
      shortcuts: () => {
        setShortcuts(true);
      },
      docs: () => {
        if (backend) return api.openDocs(backend.path, 'swagger');
      },
    },
    list,
    context,
  );
  const run = (id: string) => {
    void executeCommand(commands, id, context).catch(report);
  };
  const menu = buildMenu(commands, context);
  const nativeReady = useNativeMenu(api, menu, run, report);
  useShortcuts(commands, run, nativeReady ? menuCommandIds(menu, commands) : undefined);
  const place =
    route.kind === 'place' && backend ? route.place : 'mocks';
  const railCurrent: RailId | null =
    route.kind === 'home'
      ? 'home'
      : route.kind === 'area'
        ? route.area
        : place === 'mocks' || place === 'content'
          ? place
          : place === 'runner'
            ? 'requests'
            : // Traffic and Settings open from a backend's card on Home, so Home stays lit (T17.M15).
              'home';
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
    <GuideContext value={showGuide}>
    <div className="signal-app">
      <div className="signal-window yard-window" data-sidebar={sidebarVisible} data-guide={guideOpen}>
        <Toolbar
          sidebarVisible={route.kind === 'home' ? sidebarVisible : undefined}
          backend={backend}
          backends={list}
          onSwitch={(path) => {
            open(path, route.kind === 'place' ? route.place : undefined);
          }}
          place={route.kind === 'place' ? place : undefined}
          area={route.kind === 'area' ? route.area : undefined}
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
          onHelp={toggleGuide}
          onSearch={() => {
            setPalette('search');
          }}
        />
        <Rail current={railCurrent} onSelect={select} />
        <Sidebar
          hidden={!sidebarVisible}
          state={{ ...state, route: route.kind === 'place' ? { ...route, place } : route }}
          dispatch={dispatch}
          backends={list}
          roleFor={roleFor}
          canCreate={canCreate}
          onCreate={() => {
            setDialog('create');
          }}
          onConnect={setConnecting}
          onShare={setSharing}
          onForget={setRemoving}
        />
        <div className="signal-main">
          {backend && route.kind === 'place' && (
            <SimulationNotice
              backend={backend}
              canManage={canManage(backend.path)}
              onOpen={() => {
                dispatch({ type: 'place', place: 'settings' });
                setSettingsRequest({ backend: backend.path, section: 'simulate', seq: (settingsRequest?.seq ?? 0) + 1 });
              }}
            />
          )}
          {backend && route.kind === 'place' && <TrustNotice backend={backend} owner={roleFor(backend.path) === 'owner'} />}
          {backend && backend.state !== 'running' && (
            <div
              className={`signal-notice ${backend.state}`}
              role={backend.state === 'error' ? 'alert' : 'status'}
              aria-label="Backend status"
            >
              {backend.state === 'stopped' ? (
                <>
                  <p>
                    {backend.name} is stopped. Start it to see and edit its mocks, content and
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
                  <UsePort backend={backend} disabled={!canManage(backend.path)} />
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
            {route.kind === 'area' && route.area === 'agents' ? (
              <AgentsScreen recent={state.recentBackends} />
            ) : route.kind === 'area' && route.area === 'share' ? (
              <ShareScreen />
            ) : route.kind === 'area' ? (
              <div className="signal-empty yard-area">
                <h1>{AREA_NAMES[route.area]}</h1>
                <p>{AREA_ABOUT[route.area]}</p>
                <p className="signal-muted">This place isn't built yet. A later part of the plan adds it.</p>
              </div>
            ) : route.kind === 'home' ? (
              <Home
                onOpen={open}
                onCreate={() => {
                  setDialog('create');
                }}
                onOpenFolder={openFolder}
                onForget={setRemoving}
                onShare={setSharing}
                onConnect={setConnecting}
                onShowMe={showMe}
                onGuide={showGuide}
                canCreate={canCreate}
                canManage={canManage}
              />
            ) : backend ? (
              <RoleProvider role={roleFor(backend.path)}>
                <div className={place === 'runner' ? 'signal-place runner-place' : place === 'mocks' ? 'signal-place mocks-place' : place === 'settings' ? 'signal-place settings-place' : place === 'traffic' && backend.state === 'running' ? 'signal-place traffic-place' : 'signal-place'}>
                  <h1 className="signal-sr-only">{PLACE_NAMES[place]}</h1>
                  <Suspense fallback={<Skeleton label={`Reading ${PLACE_NAMES[place]}`} variant={PLACE_SKELETONS[place]} />}>
                  {place === 'runner' ? (
                    <BackendOnly backend={backend} show={(path) => <Suspense fallback={<Skeleton label="Reading Requests" variant="list" />}><RequestsScreen backend={path} /></Suspense>} />
                  ) : place === 'mocks' ? (
                    <BackendOnly
                      backend={backend}
                      show={() => (
                        <MocksScreen
                          backend={backend}
                          routesHidden={routesHidden}
                          onToggleRoutes={() => {
                            setRoutesHidden((hidden) => !hidden);
                          }}
                          onOpenTable={(name) => {
                            setContentTable({ backend: backend.path, name });
                            open(backend.path, 'content');
                          }}
                        />
                      )}
                    />
                  ) : place === 'traffic' ? (
                    <BackendOnly
                      backend={backend}
                      show={() => (
                        <TrafficScreen
                          backend={backend}
                          onSettings={canEditSettings(roleFor(backend.path)) ? () => { dispatch({ type: 'place', place: 'settings' }); } : undefined}
                          onOpenRequests={() => { dispatch({ type: 'place', place: 'runner' }); }}
                        />
                      )}
                    />
                  ) : place === 'settings' ? (
                    <SettingsPage backend={backend} onOpen={open} onRemoved={() => { dispatch({ type: 'forget', backend: backend.path }); }} request={settingsRequest ?? undefined} />
                  ) : (
                    <ContentPlace
                      key={contentTable?.backend === backend.path ? `${backend.path}:${contentTable.name}` : backend.path}
                      backend={backend}
                      {...(contentTable?.backend === backend.path ? { initialTable: contentTable.name } : {})}
                    />
                  )}
                  </Suspense>
                </div>
              </RoleProvider>
            ) : (
              <div className="signal-empty">
                <h1>Backend unavailable</h1>
                <p>
                  {backends.isPending
                    ? 'Reading the backend…'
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
        {guideOpen && (
          <GuidePanel
            screen={helpScreen}
            pageId={guidePick?.screen === helpScreen ? guidePick.page : undefined}
            shortcut={commands.find((command) => command.id === 'app:help')?.shortcut}
            onChoose={(page) => {
              setGuidePick({ page, screen: helpScreen });
            }}
            onClose={() => {
              setGuideOpen(false);
            }}
            onTour={(id) => {
              const found = tourById(id);
              if (found) startTour(found, backend?.path ?? list[0]?.path);
            }}
          />
        )}
        {shortcuts && <ShortcutsSheet commands={commands} onClose={() => { setShortcuts(false); }} />}
        <Suspense fallback={null}><WhatsNew onGuide={showGuide} /></Suspense>
        {tour && <Suspense fallback={null}><Tour key={tour.id} tour={tour} onEnd={() => { setTour(null); }} /></Suspense>}
        {palette && (
          <CommandPalette
            mode={palette}
            commands={commands}
            context={context}
            onClose={() => {
              setPalette(null);
            }}
            onRun={run}
            onGuide={showGuide}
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
            {...(canEditSettings(roleFor(connectBackend.path))
              ? {
                  onSettings: () => {
                    setConnecting(null);
                    open(connectBackend.path, 'settings');
                  },
                }
              : {})}
          >
            {helpPage !== null && <HelpSheet key={helpPage} screen="connect" pageId={helpPage} onClose={() => { setHelpPage(null); }} />}
          </ConnectSheet>
        )}
        {sharing && (
          <ShareDialog
            backend={list.find((b) => b.path === sharing.path) ?? sharing}
            onClose={() => {
              setSharing(null);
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
    </GuideContext>
  );
}
