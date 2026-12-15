import { useMutation, useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { BRAND } from '../brand';
import { Tip } from '../guide/Tip';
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
import { DeviceQrSheet } from './DeviceQrSheet';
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
  onShowMe: (target: ShowTarget) => void;
  onGuide: (page: string) => void;
  canCreate: boolean;
  canManage: (path: string) => boolean;
}>;
export function Home({
  onOpen,
  onCreate,
  onOpenFolder,
  onForget,
  onShare,
  onShowMe,
  onGuide,
  canCreate,
  canManage,
}: HomeProps) {
  const api = useApi();
  const backends = useBackends();
  const list = backends.data ?? [];
  const [error, setError] = useState<string | null>(null);
  const [qrFor, setQrFor] = useState<BackendStatus | null>(null);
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
    // A start that fails leaves its reason on the backend, and the card shows it there: once (UX-4).
    engine.mutate({ kind, paths: [backend.path] }, kind === 'stop' ? { onError: report } : {});
  };
  const trusted = devices.data?.devices.some((device) => device.trust === 'trusted') === true;
  const used = new Set<UsageFlag>([...usage, ...(list.length > 0 ? ['project' as const] : []), ...(trusted ? ['trust-https' as const] : [])]);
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
        {list.length > 0 && <Suspense fallback={null}><DidYouKnow used={used} onShowMe={onShowMe} /></Suspense>}
        {demoBackend !== undefined && (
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
                      <h2>{backend.name}</h2>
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
                    <div className="signal-folder" title={backend.path}>
                      {backend.path}
                    </div>
                    {backend.error && (
                      <div className="yard-card-error">
                        <p className="signal-row-error">{backend.error}</p>
                        <UsePort backend={backend} disabled={!manage} />
                      </div>
                    )}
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
                      <button
                        type="button"
                        onClick={() => {
                          onOpen(backend.path, 'traffic');
                        }}
                      >
                        Traffic
                      </button>
                      {manage && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpen(backend.path, 'settings');
                          }}
                        >
                          Settings
                        </button>
                      )}
                      {api.team === null && backend.state === 'running' && (
                        <button
                          type="button"
                          aria-label={`Device QR for ${backend.name}`}
                          onClick={() => {
                            setQrFor(backend);
                          }}
                        >
                          QR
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
                      <button
                        type="button"
                        aria-label={`Open ${backend.name}`}
                        onClick={() => {
                          onOpen(backend.path);
                        }}
                      >
                        Open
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
                      ...(api.team === null && onShare
                        ? [
                            {
                              id: 'share',
                              label: 'Share a link…',
                              disabledReason: menu.backend.state === 'running' ? undefined : 'Start the backend first',
                              onSelect: () => {
                                onShare(menu.backend);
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
            <Tip id="home-backend-actions" screen="home">Open a backend to see its mocks. Its card also opens Traffic and Settings.</Tip>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      {list.length > 0 && <GetStarted used={used} onShowMe={onShowMe} />}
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
      {qrFor && (
        <DeviceQrSheet
          backend={qrFor}
          onClose={() => {
            setQrFor(null);
          }}
        />
      )}
    </div>
  );
}
