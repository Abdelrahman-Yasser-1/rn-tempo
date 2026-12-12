import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BRAND } from '../brand';
import { Tip } from '../guide/Tip';
import { HelpLink } from '../guide/HelpLink';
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
import type { Place } from './signalStore';
export type HomeProps = Readonly<{
  onOpen: (path: string, place?: Place) => void;
  onCreate: () => void;
  onOpenFolder: () => void;
  onForget: (backend: BackendStatus) => void;
  recent: readonly string[];
  canCreate: boolean;
  canManage: (path: string) => boolean;
}>;
export function Home({
  onOpen,
  onCreate,
  onOpenFolder,
  onForget,
  recent,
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
  const devices = useQuery({
    queryKey: DEVICES_KEY,
    queryFn: () => api.listDevices(),
    enabled: api.capabilities.mode === 'desktop',
    refetchInterval: 10000,
  });
  const report = (error: unknown) => {
    setError(error instanceof Error ? error.message : String(error));
  };
  const running = list.filter((backend) => backend.state === 'running');
  const first = list[0];
  const opened = recent.some((path) => list.some((b) => b.path === path));
  const progress = Number(Boolean(first)) + Number(running.length > 0) + Number(opened);
  const run = (backend: BackendStatus) => {
    engine.mutate(
      { kind: backend.state === 'running' ? 'stop' : 'start', paths: [backend.path] },
      { onError: report },
    );
  };
  const steps = [
    {
      label: 'Create or open a backend',
      done: Boolean(first),
      disabled: !canCreate,
      action: onCreate,
    },
    {
      label: 'Start a backend',
      done: running.length > 0,
      disabled:
        !first ||
        engine.isPending ||
        !canManage(first.path) ||
        first.state === 'starting' ||
        first.state === 'running',
      action: () => {
        if (first) run(first);
      },
    },
    {
      label: 'Open a backend',
      done: opened,
      disabled: !first,
      action: () => {
        if (first) onOpen(first.path);
      },
    },
  ];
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
        </div>
        {backends.isPending ? (
          <p role="status">Loading backends…</p>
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
              </div>
            )}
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
                    {backend.error && <p className="signal-row-error">{backend.error}</p>}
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
      {list.length > 0 && (
        <section aria-labelledby="signal-started">
          <div className="signal-section-heading">
            <h2 id="signal-started">Get started</h2>
            <span className="signal-muted">{progress} of 3 complete</span>
            <progress value={progress} max={3} aria-label="Get started progress" />
          </div>
          <ul className="signal-checklist">
            {steps.map((step) => (
              <li key={step.label}>
                <span aria-hidden="true">{step.done ? '✓' : '○'}</span>
                <button type="button" disabled={step.disabled} onClick={step.action}>
                  {step.label}
                </button>
                <span className="sr-only">{step.done ? 'Complete' : 'Incomplete'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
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
          <p role="status">Loading devices…</p>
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
