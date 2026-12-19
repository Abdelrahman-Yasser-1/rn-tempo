import { useMutation, useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { BRAND } from '../brand';
import { Tip, useTips } from '../guide/Tip';
import { builtChecklist } from '../guide/checklist';
import { pickSuggestion } from '../guide/discovery';
import { HelpLink } from '../guide/HelpLink';
import { GetStarted } from '../guide/GetStarted';
import { createDemo, demoPaths, DEMO_NAME } from '../guide/demo';
import { saveOnboarding, showsOnboarding, useOnboarding } from '../guide/onboardingState';
import type { ShowTarget } from '../guide/checklist';
import { useUsage, type UsageFlag } from '../guide/usage';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { ContextMenu, menuPosition, type MenuPosition } from '../components/ContextMenu';
import { revealTitle } from '../commands/registry';
import { useBackends } from '../hooks/lb';
import { useEngineActions } from '../hooks/useEngineActions';
import { StatusChip } from '../components/StatusChip';
import { DEVICES_KEY, KIND, TRUST, trustSummary } from '../lib/devices';
import { BackendState, backendPort } from './BackendState';
import { NetworkLine } from './NetworkLine';
import { UsePort } from './UsePort';
import { ShareSummary } from '../share/ShareSummary';
import type { Place } from './signalStore';
import { Skeleton } from '../ui/Skeleton';
/** Loaded on its own, like every guide extra that the first paint does not need. */
const DidYouKnow = lazy(() => import('../guide/DidYouKnow').then((module) => ({ default: module.DidYouKnow })));
const Onboarding = lazy(() => import('../guide/Onboarding').then((module) => ({ default: module.Onboarding })));
const DemoCard = lazy(() => import('../guide/DemoCard').then((module) => ({ default: module.DemoCard })));
export type HomeProps = Readonly<{
  onOpen: (path: string, place?: Place) => void;
  onCreate: () => void;
  onOpenFolder: () => void;
  onForget: (backend: BackendStatus) => void;
  /** Opens Share a link for a backend on this computer (T17.I3). */
  onShare?: (backend: BackendStatus) => void;
  /** Opens Connect for a backend: addresses, the snippet and the QR (UX-16). */
  onConnect?: (backend: BackendStatus) => void;
  onShowMe: (target: ShowTarget) => void;
  onGuide: (page: string) => void;
  canCreate: boolean;
  canManage: (path: string) => boolean;
}>;
/**
 * Home shows one nudge at a time (T17.M16): setup on a first run, the demo's card for a demo backend, Get started until
 * its Basics are done, then one Did you know while a feature is untried, then the rest of Get started, and last the tip.
 */
export function homeNudge({
  setup,
  demo,
  backends,
  used,
  suggestion,
}: Readonly<{ setup: boolean; demo: boolean; backends: number; used: ReadonlySet<UsageFlag>; suggestion: boolean }>):
  | 'setup'
  | 'demo'
  | 'get-started'
  | 'did-you-know'
  | 'tip'
  | null {
  if (setup) return 'setup';
  if (backends === 0) return null;
  if (demo) return 'demo';
  const levels = builtChecklist();
  const done = (items: readonly { flag: UsageFlag }[]) => items.every((item) => used.has(item.flag));
  if (!done(levels[0]?.items ?? [])) return 'get-started';
  if (suggestion) return 'did-you-know';
  return levels.every((level) => done(level.items)) ? 'tip' : 'get-started';
}

/** A folder line that only says the name again, like `shop` under Shop, is left off the card (UX-16). */
function repeatsName(backend: BackendStatus): boolean {
  const folder = backend.path.split(/[\\/]/).filter(Boolean).at(-1) ?? backend.path;
  return folder.toLowerCase() === backend.name.toLowerCase();
}

export function Home({
  onOpen,
  onCreate,
  onOpenFolder,
  onForget,
  onShare,
  onConnect,
  onShowMe,
  onGuide,
  canCreate,
  canManage,
}: HomeProps) {
  const api = useApi();
  const backends = useBackends();
  const list = backends.data ?? [];
  const [error, setError] = useState<string | null>(null);
  /** A start the engine refused outright (an HTTP error), by backend path, for the card to show. */
  const [startErrors, setStartErrors] = useState<Readonly<Record<string, string>>>({});
  const [menu, setMenu] = useState<{
    backend: BackendStatus;
    position: MenuPosition;
    returnFocus: HTMLElement;
  } | null>(null);
  const engine = useEngineActions();
  const usage = useUsage();
  const devices = useQuery({
    queryKey: DEVICES_KEY,
    queryFn: () => api.listDevices(),
    enabled: api.capabilities.mode === 'desktop',
    refetchInterval: 10000,
  });
  const report = (error: unknown) => {
    setError(error instanceof Error ? error.message : String(error));
  };
  const demo = useMutation({
    mutationFn: () => createDemo(api),
    onSuccess: (created) => {
      if (created !== null) onOpen(created.path);
    },
    onError: report,
  });
  const setup = useOnboarding();
  const setupShown = showsOnboarding(setup, backends.data);
  const demos = demoPaths();
  const demoBackend = list.find((backend) => demos.has(backend.path));
  const running = list.filter((backend) => backend.state === 'running');
  const run = (backend: BackendStatus) => {
    const kind = backend.state === 'running' ? 'stop' : 'start';
    if (kind === 'stop') {
      engine.mutate({ kind, paths: [backend.path] }, { onError: report });
      return;
    }
    setStartErrors((existing) => Object.fromEntries(Object.entries(existing).filter(([path]) => path !== backend.path)));
    // A failed start shows on its card, once: the engine's backend.error when it set one, else the refusal (UX-4).
    engine.mutate(
      { kind, paths: [backend.path] },
      {
        onError: (failure) => {
          const message = failure instanceof Error ? failure.message : String(failure);
          setStartErrors((existing) => ({ ...existing, [backend.path]: message }));
        },
      },
    );
  };
  const trusted = devices.data?.devices.some((device) => device.trust === 'trusted') === true;
  const used = new Set<UsageFlag>([...usage, ...(list.length > 0 ? ['project' as const] : []), ...(trusted ? ['trust-https' as const] : [])]);
  const tips = useTips();
  const nudge = homeNudge({
    setup: setupShown,
    demo: demoBackend !== undefined,
    backends: list.length,
    used,
    suggestion: tips.enabled && pickSuggestion(used, tips.dismissed) !== null,
  });
  return (
    <div className="signal-home">
      <section aria-labelledby="signal-backends-title">
        <div className="yard-page-head">
          <div>
            <h1 id="signal-backends-title">Workspace</h1>
            <p className="signal-muted">
              {list.length === 1 ? '1 backend' : `${list.length} backends`} · {running.length} running ·{' '}
              {list.length - running.length} stopped
            </p>
          </div>
          {!setupShown && (
            <button type="button" className="signal-quiet" onClick={() => { saveOnboarding({ step: 0, done: false }); }}>
              Set up
            </button>
          )}
        </div>
        {setupShown && (
          <Suspense fallback={null}>
            <Onboarding
              state={setup ?? { step: 0, done: false, framework: null }}
              backends={list}
              canCreate={canCreate}
              onCreate={onCreate}
              onOpenFolder={onOpenFolder}
              onShowMe={onShowMe}
            />
          </Suspense>
        )}
        {nudge === 'did-you-know' && <Suspense fallback={null}><DidYouKnow used={used} onShowMe={onShowMe} /></Suspense>}
        {nudge === 'demo' && demoBackend !== undefined && (
          <Suspense fallback={null}>
            <DemoCard backend={demoBackend} onOpen={onOpen} onGuide={onGuide} />
          </Suspense>
        )}
        {backends.isPending ? (
          <Skeleton label="Reading backends" variant="list" />
        ) : backends.isError ? (
          <p role="alert">{backends.error.message}</p>
        ) : list.length === 0 ? (
          <div className="signal-empty">
            <h2>No backends yet</h2>
            <p>
              A backend is a folder with a backend.json file. {BRAND.product.name} serves it on this{' '}
              {api.capabilities.mode === 'desktop' ? 'Mac' : 'server'}.
            </p>
            <HelpLink page="home">Learn more</HelpLink>
            {canCreate && (
              <div className="signal-actions">
                <button type="button" className="primary" onClick={onCreate}>
                  New backend
                </button>
                <button type="button" onClick={onOpenFolder}>
                  Open folder
                </button>
                <button type="button" disabled={demo.isPending} onClick={() => { demo.mutate(); }}>
                  Try the {DEMO_NAME}
                </button>
              </div>
            )}
            {demo.isPending && <p role="status">Making the {DEMO_NAME}…</p>}
          </div>
        ) : (
          <>
            <ul className="yard-cards" aria-label="Backends">
              {list.map((backend) => {
                const port = backendPort(backend);
                const manage = canManage(backend.path);
                return (
                  <li key={backend.path} className="yard-card" aria-label={backend.name}>
                    <div className="yard-card-head">
                      {/* The name is the card's one Open action: it covers the card, and Enter on it opens (UX-16). */}
                      <h2>
                        <button
                          type="button"
                          className="yard-card-open"
                          aria-label={`Open ${backend.name}`}
                          onClick={() => {
                            onOpen(backend.path);
                          }}
                        >
                          {backend.name}
                        </button>
                      </h2>
                      <button
                        type="button"
                        className="signal-quiet yard-more"
                        aria-label={`More actions for ${backend.name}`}
                        aria-haspopup="menu"
                        onClick={(e) => {
                          setMenu({ backend, position: menuPosition(e.currentTarget), returnFocus: e.currentTarget });
                        }}
                      >
                        ⋮
                      </button>
                    </div>
                    <div className="yard-chips">
                      <code className={backend.state === 'running' ? 'yard-chip live' : 'yard-chip'}>
                        {port === null ? 'no port' : `:${port}`}
                      </code>
                      <span className="yard-chip">
                        <BackendState state={backend.state} word />
                      </span>
                    </div>
                    {!repeatsName(backend) && (
                      <div className="signal-folder" title={backend.path}>
                        {backend.path}
                      </div>
                    )}
                    {backend.error ? (
                      <div className="yard-card-error">
                        <p className="signal-row-error">{backend.error}</p>
                        <UsePort backend={backend} disabled={!manage} />
                      </div>
                    ) : startErrors[backend.path] !== undefined && backend.state !== 'running' ? (
                      <div className="yard-card-error">
                        <p className="signal-row-error" role="alert">{startErrors[backend.path]}</p>
                      </div>
                    ) : null}
                    <NetworkLine
                      backend={backend}
                      onSettings={() => {
                        onOpen(backend.path, 'settings');
                      }}
                    />
                    {api.team === null && (
                      <ShareSummary
                        backend={backend}
                        {...(onShare
                          ? {
                              onDetails: () => {
                                onShare(backend);
                              },
                            }
                          : {})}
                      />
                    )}
                    <div className="yard-card-foot">
                      {onConnect && (
                        <button
                          type="button"
                          aria-label={`Connect ${backend.name}`}
                          onClick={() => {
                            onConnect(backend);
                          }}
                        >
                          Connect
                        </button>
                      )}
                      <span className="signal-grow" />
                      <button
                        type="button"
                        disabled={engine.isPending || backend.state === 'starting' || !manage}
                        onClick={() => {
                          run(backend);
                        }}
                      >
                        {backend.state === 'running' ? 'Stop' : 'Start'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <ContextMenu
              label={menu?.backend.name ?? 'Backend actions'}
              position={menu?.position ?? null}
              returnFocus={menu?.returnFocus}
              onClose={() => {
                setMenu(null);
              }}
              items={
                menu
                  ? [
                      {
                        id: 'traffic',
                        label: 'Traffic',
                        onSelect: () => {
                          onOpen(menu.backend.path, 'traffic');
                        },
                      },
                      ...(canManage(menu.backend.path)
                        ? [
                            {
                              id: 'settings',
                              label: 'Settings',
                              onSelect: () => {
                                onOpen(menu.backend.path, 'settings');
                              },
                            },
                          ]
                        : []),
                      ...(api.capabilities.mode === 'desktop'
                        ? [
                            {
                              id: 'reveal',
                              label: revealTitle(),
                              onSelect: () => {
                                void api.reveal(menu.backend.path, 'folder').catch(report);
                              },
                            },
                          ]
                        : []),
                      {
                        id: 'remove',
                        label: 'Remove from list',
                        disabledReason: canManage(menu.backend.path) ? undefined : 'An admin role is required',
                        onSelect: () => {
                          onForget(menu.backend);
                        },
                      },
                    ]
                  : []
              }
            />
            {nudge === 'tip' && <Tip id="home-backend-actions" screen="home">Click a backend to open its mocks. Its ⋮ menu opens Traffic and Settings.</Tip>}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      {nudge === 'get-started' && <GetStarted used={used} onShowMe={onShowMe} />}
      <section aria-labelledby="signal-devices">
        <h2 id="signal-devices">Devices</h2>
        <p className="signal-muted">
          {devices.data?.hasCa === true
            ? trustSummary(devices.data.devices)
            : devices.data?.hasCa === false
              ? 'Simulators, emulators and browsers on this Mac. There is no local CA yet, so HTTPS trust is unknown.'
              : 'Simulators, emulators and browsers on this Mac.'}
        </p>
        {devices.isError && <p role="alert">{devices.error.message}</p>}
        {devices.isPending && api.capabilities.mode === 'desktop' ? (
          <Skeleton label="Reading devices" variant="list" />
        ) : devices.data?.devices.length ? (
          <ul className="signal-devices" aria-label="Devices">
            {devices.data.devices.map((device) => (
              <li key={device.id}>
                <strong>{device.name}</strong>
                <span className="signal-muted">{[KIND[device.kind], device.detail].filter(Boolean).join(' · ')}</span>
                <StatusChip tone={TRUST[device.trust].tone} icon={TRUST[device.trust].icon} text={TRUST[device.trust].text} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="signal-muted">
            {api.capabilities.mode === 'desktop'
              ? 'No simulator, emulator or USB device found. Boot or connect one to see it here.'
              : 'Device discovery is available in the desktop app.'}
          </p>
        )}
        {devices.data?.problems.map((problem) => (
          <p key={problem} className="signal-muted">
            {problem}
          </p>
        ))}
      </section>
    </div>
  );
}
