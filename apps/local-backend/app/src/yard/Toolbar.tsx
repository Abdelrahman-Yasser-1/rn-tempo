import { useState } from 'react';

import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { useEngineActions } from '../hooks/useEngineActions';
import { backendSubtitle } from './BackendState';
import { BackendSwitcher } from './BackendSwitcher';
import { DeviceQrSheet } from './DeviceQrSheet';
import { Icon } from './Icon';
import { AREA_NAMES, PLACE_NAMES } from './places';
import type { Area, Place } from './signalStore';
export function Toolbar({
  backend,
  backends = [],
  onSwitch,
  sidebarVisible,
  place,
  area,
  onToggle,
  onConnect,
  onCreate,
  onOpenFolder,
  onSearch,
  onHelp,
  canCreate,
  canManage,
}: Readonly<{
  backend?: BackendStatus;
  /** Every backend, for the crumb's switcher. */
  backends?: readonly BackendStatus[];
  /** Opens another backend in the same place (UX-1). */
  onSwitch?: (path: string) => void;
  /** Whether the Backends column shows; undefined where there is none (inside a backend). */
  sidebarVisible?: boolean;
  place?: Place;
  area?: Area;
  onToggle: () => void;
  onConnect: () => void;
  onCreate: () => void;
  onOpenFolder: () => void;
  onSearch: () => void;
  onHelp: () => void;
  canCreate: boolean;
  canManage: boolean;
}>) {
  const engine = useEngineActions();
  const api = useApi();
  const [qr, setQr] = useState(false);
  return (
    <header className="signal-toolbar yard-titlebar" data-tauri-drag-region="deep">
      {sidebarVisible !== undefined && (
        <button
          type="button"
          className="signal-quiet"
          onClick={onToggle}
          id="signal-sidebar-toggle"
          aria-controls="signal-backends"
          aria-expanded={sidebarVisible}
          aria-label="Show or hide the sidebar"
          title="Sidebar (⌃⌘S)"
        >
          <Icon name="sidebar" />
        </button>
      )}
      <div className="signal-title yard-crumbs">
        {backend && place ? (
          <>
            {onSwitch ? (
              <BackendSwitcher backend={backend} backends={backends.length > 0 ? backends : [backend]} onSwitch={onSwitch} />
            ) : (
              <span className="yard-crumb">{backend.name}</span>
            )}
            <span className="yard-crumb-sep" aria-hidden="true">
              /
            </span>
            <strong>{PLACE_NAMES[place]}</strong>
            <span className="signal-sr-only">{backendSubtitle(backend)}</span>
          </>
        ) : (
          <strong>{area ? AREA_NAMES[area] : 'Workspace'}</strong>
        )}
      </div>
      <button type="button" className="signal-search" aria-label="Search" onClick={onSearch}>
        <Icon name="search" />
        <span>Search backends, routes and commands</span>
        <kbd>⌘K</kbd>
      </button>
      {backend ? (
        <>
          <button
            type="button"
            disabled={!canManage || engine.isPending || backend.state === 'starting'}
            onClick={() => {
              engine.mutate({
                kind: backend.state === 'running' ? 'stop' : 'start',
                paths: [backend.path],
              });
            }}
          >
            {backend.state === 'running' ? 'Stop' : 'Start'}
          </button>
          <button type="button" onClick={onConnect}>
            Connect
          </button>
          {api.team === null && (
            <button
              type="button"
              disabled={backend.state !== 'running'}
              title={backend.state === 'running' ? undefined : 'Start the backend first'}
              onClick={() => {
                setQr(true);
              }}
            >
              Device QR
            </button>
          )}
        </>
      ) : (
        canCreate && (
          <>
            <button type="button" onClick={onCreate}>
              New backend
            </button>
            <button type="button" onClick={onOpenFolder}>
              Open folder
            </button>
          </>
        )
      )}
      <button type="button" className="signal-quiet" aria-label="Help for this screen" title="Help (⌘?)" onClick={onHelp}>?</button>
      {engine.error && <span role="alert">{engine.error.message}</span>}
      {qr && backend && (
        <DeviceQrSheet
          backend={backend}
          onClose={() => {
            setQr(false);
          }}
        />
      )}
    </header>
  );
}
