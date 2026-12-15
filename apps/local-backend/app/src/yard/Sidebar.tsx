import { useRef, useState, type Dispatch, type KeyboardEvent } from 'react';
import { useApi } from '../api/context';
import { atLeast, type Role } from '../api/team';
import type { BackendStatus } from '../api/types';
import {
  ContextMenu,
  menuPosition,
  type MenuItem,
  type MenuPosition,
} from '../components/ContextMenu';
import { revealTitle } from '../commands/registry';
import { useMe } from '../hooks/team';
import { useEngineActions } from '../hooks/useEngineActions';
import { BackendState, backendPort, STATE_WORD } from './BackendState';
import { DeviceQrSheet } from './DeviceQrSheet';
import { PLACE_NAMES } from './places';
import type { SignalAction, SignalState } from './signalStore';

/** Running groups the backends that serve or are about to; Stopped groups the rest, failures included. */
const GROUPS = [
  { id: 'running', label: 'Running', match: (b: BackendStatus) => b.state === 'running' || b.state === 'starting' },
  { id: 'stopped', label: 'Stopped', match: (b: BackendStatus) => b.state === 'stopped' || b.state === 'error' },
] as const;
export type SidebarProps = Readonly<{
  state: SignalState;
  hidden?: boolean;
  dispatch: Dispatch<SignalAction>;
  backends: readonly BackendStatus[];
  onCreate: () => void;
  onConnect: (backend: BackendStatus) => void;
  /** Opens Share a link for a backend on this computer (T17.I3). */
  onShare?: (backend: BackendStatus) => void;
  onForget: (backend: BackendStatus) => void;
  canCreate: boolean;
  roleFor: (path: string) => Role;
}>;
export function Sidebar({
  state,
  hidden = false,
  dispatch,
  backends,
  onCreate,
  onConnect,
  onShare,
  onForget,
  canCreate,
  roleFor,
}: SidebarProps) {
  const api = useApi();
  const me = useMe();
  const engine = useEngineActions();
  const root = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState<{
    backend: BackendStatus;
    position: MenuPosition;
    returnFocus: HTMLElement;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qrFor, setQrFor] = useState<BackendStatus | null>(null);
  const report = (error: unknown) => {
    setError(error instanceof Error ? error.message : String(error));
  };
  const run = (kind: 'start' | 'stop', paths: readonly string[]) => {
    engine.mutate({ kind, paths }, { onError: report });
  };
  const openMenu = (
    backend: BackendStatus,
    element: HTMLElement,
    position = menuPosition(element),
  ) => {
    setMenu({ backend, position, returnFocus: element });
  };
  function keyDown(event: KeyboardEvent<HTMLButtonElement>, backend?: BackendStatus) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const rows = [...(root.current?.querySelectorAll<HTMLButtonElement>('.yard-backend-row') ?? [])];
      rows[
        (rows.indexOf(event.currentTarget) + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) %
          rows.length
      ]?.focus();
    } else if (
      backend &&
      ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu')
    ) {
      event.preventDefault();
      openMenu(backend, event.currentTarget);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.click();
    }
  }
  function menuItems(backend: BackendStatus): readonly MenuItem[] {
    const manage = atLeast(roleFor(backend.path), 'admin');
    const blocked = engine.isPending
      ? 'An engine action is in progress'
      : !manage
        ? 'An admin role is required'
        : undefined;
    const url =
      backend.state !== 'running'
        ? null
        : api.team !== null
          ? `${me.data?.publicOrigin ?? window.location.origin}/b/${backend.path}`
          : backend.scheme && backend.port !== null
            ? `${backend.scheme}://localhost:${backend.port}`
            : null;
    return [
      {
        id: 'open',
        label: 'Open',
        onSelect: () => {
          dispatch({ type: 'open', backend: backend.path });
        },
      },
      ...(['traffic', 'settings'] as const).map((place) => ({
        id: place,
        label: PLACE_NAMES[place],
        onSelect: () => {
          dispatch({ type: 'open', backend: backend.path, place });
        },
      })),
      {
        id: 'run',
        label: `${backend.state === 'running' ? 'Stop' : 'Start'} ${backend.name}`,
        disabledReason: blocked ?? (backend.state === 'starting' ? 'Starting' : undefined),
        onSelect: () => {
          run(backend.state === 'running' ? 'stop' : 'start', [backend.path]);
        },
      },
      {
        id: 'restart',
        label: 'Restart',
        disabledReason: blocked ?? (backend.state === 'starting' ? 'Starting' : undefined),
        onSelect: () => {
          engine.mutate(
            { kind: 'stop', paths: [backend.path] },
            {
              onSuccess: () => {
                run('start', [backend.path]);
              },
              onError: report,
            },
          );
        },
      },
      { id: 'sep1', separator: true },
      {
        id: 'connect',
        label: 'Connect a device…',
        onSelect: () => {
          onConnect(backend);
        },
      },
      ...(api.team === null && onShare
        ? [
            {
              id: 'share',
              label: 'Share a link…',
              disabledReason: backend.state === 'running' ? undefined : 'Start the backend first',
              onSelect: () => {
                onShare(backend);
              },
            },
          ]
        : []),
      ...(api.team === null
        ? [
            {
              id: 'qr',
              label: 'Show device QR…',
              disabledReason: backend.state === 'running' ? undefined : 'Start the backend first',
              onSelect: () => {
                setQrFor(backend);
              },
            },
          ]
        : []),
      {
        id: 'copy',
        label: 'Copy address',
        disabledReason: url ? undefined : 'Start the backend first',
        onSelect: () => {
          if (url)
            void Promise.resolve()
              .then(() => navigator.clipboard.writeText(url))
              .catch(report);
        },
      },
      { id: 'sep2', separator: true },
      ...(api.capabilities.mode === 'desktop'
        ? [
            {
              id: 'reveal',
              label: revealTitle(),
              onSelect: () => {
                void api.reveal(backend.path, 'folder').catch(report);
              },
            },
          ]
        : []),
      {
        id: 'remove',
        label: 'Remove from list',
        disabledReason: blocked,
        onSelect: () => {
          onForget(backend);
        },
      },
      { id: 'sep3', separator: true },
      {
        id: 'stopAll',
        label: 'Stop all backends',
        disabledReason:
          engine.isPending ||
          !backends.some((b) => b.state === 'running' && atLeast(roleFor(b.path), 'admin'))
            ? 'No running backends you can stop'
            : undefined,
        onSelect: () => {
          run(
            'stop',
            backends
              .filter((b) => b.state === 'running' && atLeast(roleFor(b.path), 'admin'))
              .map((b) => b.path),
          );
        },
      },
    ];
  }
  const running = backends.filter((b) => b.state === 'running').length;
  return (
    <nav id="signal-backends" className="signal-sidebar" aria-label="Backends" hidden={hidden} ref={root}>
      <div className="yard-list-head">
        <h2>Backends</h2>
        <span className="yard-count">· {running === backends.length ? `${String(running)} running` : `${String(running)} of ${String(backends.length)} running`}</span>
        {canCreate && (
          <button type="button" className="signal-quiet" aria-label="New backend" title="New backend" onClick={onCreate}>
            ＋
          </button>
        )}
      </div>
      <div className="signal-side-list">
        {GROUPS.map((group) => {
          const rows = backends.filter(group.match);
          if (rows.length === 0) return null;
          return (
            <section key={group.id} aria-label={group.label}>
              <h3 className="signal-side-heading">{group.label}</h3>
              {rows.map((backend) => {
                const port = backendPort(backend);
                const selected = state.route.kind === 'place' && state.route.backend === backend.path;
                return (
                  <button
                    key={backend.path}
                    type="button"
                    className="signal-side-item yard-backend-row"
                    aria-label={`${backend.name}, ${STATE_WORD[backend.state]}`}
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => {
                      dispatch({ type: 'open', backend: backend.path });
                    }}
                    onKeyDown={(e) => {
                      keyDown(e, backend);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openMenu(backend, e.currentTarget, { x: e.clientX, y: e.clientY });
                    }}
                  >
                    <BackendState state={backend.state} />
                    <span className="signal-grow">{backend.name}</span>
                    {port !== null && <code className="yard-port">:{port}</code>}
                  </button>
                );
              })}
            </section>
          );
        })}
        {backends.length === 0 && <p className="signal-muted yard-list-empty">No backends yet.</p>}
      </div>
      {error && <p role="alert">{error}</p>}
      <ContextMenu
        label={menu?.backend.name ?? 'Backend actions'}
        position={menu?.position ?? null}
        returnFocus={menu?.returnFocus}
        onClose={() => {
          setMenu(null);
        }}
        items={menu ? menuItems(menu.backend) : []}
      />
      {qrFor && (
        <DeviceQrSheet
          backend={qrFor}
          onClose={() => {
            setQrFor(null);
          }}
        />
      )}
    </nav>
  );
}
