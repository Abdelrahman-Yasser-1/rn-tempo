import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { BRAND } from '../brand';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { useBackends } from '../hooks/lb';
import { useEngineActions } from '../hooks/useEngineActions';
import { BackendState, backendPort } from './BackendState';
export type HomeProps = Readonly<{
  onOpen: (path: string) => void;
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
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = useRef<HTMLUListElement>(null);
  const engine = useEngineActions();
  const devices = useQuery({
    queryKey: ['signal', 'simulators'],
    queryFn: () => api.listSimulators(),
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
        <h1 id="signal-backends-title">Your backends</h1>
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
            <ul className="signal-backend-rows" role="listbox" aria-label="Backends" ref={rows}>
              {list.map((backend) => {
                const active = (selected ?? first?.path) === backend.path;
                const port = backendPort(backend);
                return (
                  <li
                    key={backend.path}
                    role="option"
                    aria-label={backend.name}
                    aria-selected={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => {
                      setSelected(backend.path);
                    }}
                    onDoubleClick={(e) => {
                      if (!(e.target as Element).closest('button')) onOpen(backend.path);
                    }}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onOpen(backend.path);
                      }
                      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        const index =
                          (list.indexOf(backend) + (e.key === 'ArrowDown' ? 1 : -1) + list.length) %
                          list.length;
                        const next = list[index];
                        if (next) {
                          setSelected(next.path);
                          const options =
                            rows.current?.querySelectorAll<HTMLElement>('[role="option"]');
                          options?.[index]?.focus();
                        }
                      }
                    }}
                  >
                    <div className="signal-backend-row">
                      <div className="signal-grow">
                        <strong>{backend.name}</strong>
                        <div className="signal-folder">{backend.path}</div>
                      </div>
                      <code className={backend.state === 'running' ? undefined : 'signal-muted'}>
                        {port === null ? '—' : `:${port}`}
                      </code>
                      <BackendState state={backend.state} word />
                    </div>
                    {backend.error && <p className="signal-row-error">{backend.error}</p>}
                    {active && (
                      <div className="signal-actions">
                        <button
                          type="button"
                          className="primary"
                          onClick={() => {
                            onOpen(backend.path);
                          }}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          disabled={
                            engine.isPending ||
                            backend.state === 'starting' ||
                            !canManage(backend.path)
                          }
                          onClick={() => {
                            run(backend);
                          }}
                        >
                          {backend.state === 'running' ? 'Stop' : 'Start'}
                        </button>
                        {api.capabilities.mode === 'desktop' && (
                          <button
                            type="button"
                            onClick={() => {
                              void api.reveal(backend.path, 'folder').catch(report);
                            }}
                          >
                            Show in Finder
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canManage(backend.path)}
                          onClick={() => {
                            onForget(backend);
                          }}
                        >
                          Remove from list
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="signal-muted signal-small">
              Select a backend for its actions. Enter opens it.
            </p>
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
          Simulators and phones that can reach this Mac, and whether they trust the{' '}
          {BRAND.product.name}
          certificate.
        </p>
        {devices.isError && <p role="alert">{devices.error.message}</p>}
        {devices.isPending && api.capabilities.mode === 'desktop' ? (
          <p role="status">Loading devices…</p>
        ) : devices.data?.length ? (
          <ul className="signal-devices">
            {devices.data.map((device) => (
              <li key={device.udid}>
                <strong>{device.name}</strong>
                <span className="signal-muted">{device.runtime}</span>
                <span>CA state unavailable</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="signal-muted">
            {api.capabilities.mode === 'desktop'
              ? 'No booted iOS simulators found. Boot one to see it here.'
              : 'Device discovery is available in the desktop app.'}
          </p>
        )}
      </section>
    </div>
  );
}
