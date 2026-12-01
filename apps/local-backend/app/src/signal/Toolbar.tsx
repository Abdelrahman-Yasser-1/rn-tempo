import type { BackendStatus } from '../api/types';
import { useEngineActions } from '../hooks/useEngineActions';
import { backendSubtitle } from './BackendState';
import { Icon } from './Icon';
import { PLACE_NAMES } from './places';
import type { Place } from './signalStore';
export function Toolbar({
  backend,
  sidebarVisible,
  place,
  backends,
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
  sidebarVisible?: boolean;
  place?: Place;
  backends: readonly BackendStatus[];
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
  return (
    <header className="signal-toolbar" data-tauri-drag-region="deep">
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
      <div className="signal-title">
        <strong>{backend && place ? PLACE_NAMES[place] : 'All backends'}</strong>
        <span>
          {backend
            ? backendSubtitle(backend)
            : `${backends.filter((b) => b.state === 'running').length} of ${backends.length} running`}
        </span>
      </div>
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
      <button type="button" className="signal-search" aria-label="Search" onClick={onSearch}>
        <Icon name="search" />
        <span>Search</span>
        <kbd>⌘K</kbd>
      </button>
      <button type="button" className="signal-quiet" aria-label="Help for this screen" title="Help (⌘?)" onClick={onHelp}>?</button>
      {engine.error && <span role="alert">{engine.error.message}</span>}
    </header>
  );
}
