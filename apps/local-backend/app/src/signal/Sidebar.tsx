import { useRef, useState, type Dispatch, type KeyboardEvent } from 'react';
import { Fragment } from 'react';
import { useApi } from '../api/context';
import { atLeast, type Role } from '../api/team';
import type { BackendStatus, Definition } from '../api/types';
import {
  ContextMenu,
  menuPosition,
  type MenuItem,
  type MenuPosition,
} from '../components/ContextMenu';
import { useMe } from '../hooks/team';
import { useAdminQuery } from '../hooks/lb';
import { useEngineActions } from '../hooks/useEngineActions';
import { BackendState, STATE_WORD } from './BackendState';
import { Icon } from './Icon';
import { available, PLACE_NAMES } from './places';
import { PLACES, type SignalAction, type SignalState } from './signalStore';

function EndpointCount({ backend }: { backend: BackendStatus }) {
  const definition = useAdminQuery<Definition>(backend.path, '/definition', {
    enabled: backend.state === 'running',
  });
  return definition.data ? (
    <span className="signal-count">{definition.data.endpoints?.length ?? 0}</span>
  ) : null;
}
export type SidebarProps = Readonly<{
  state: SignalState;
  hidden?: boolean;
  dispatch: Dispatch<SignalAction>;
  backends: readonly BackendStatus[];
  onCreate: () => void;
  onConnect: (backend: BackendStatus) => void;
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
      const rows = [...(root.current?.querySelectorAll<HTMLButtonElement>('.signal-side-list button') ?? [])];
      rows[
        (rows.indexOf(event.currentTarget) + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) %
          rows.length
      ]?.focus();
    } else if (backend && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      dispatch({ type: 'expand', backend: backend.path, open: event.key === 'ArrowRight' });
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
              label: 'Show in Finder',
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
  return (
    <nav id="signal-backends" className="signal-sidebar" aria-label="Backends" hidden={hidden} ref={root}>
      <div className="signal-lights" data-tauri-drag-region="deep" />
      <div className="signal-side-list">
        <button
          type="button"
          className="signal-side-item"
          aria-current={state.route.kind === 'home' ? 'page' : undefined}
          onClick={() => {
            dispatch({ type: 'home' });
          }}
          onKeyDown={(e) => {
            keyDown(e);
          }}
        >
          <Icon name="home" />
          Home
        </button>
        <div className="signal-side-heading">Backends</div>
        {backends.map((backend) => {
          const expanded = state.expanded.includes(backend.path);
          const selected = state.route.kind === 'place' && state.route.backend === backend.path;
          return (
            <Fragment key={backend.path}>
              <button
                type="button"
                className="signal-side-item"
                aria-label={`${backend.name}, ${STATE_WORD[backend.state]}`}
                aria-expanded={expanded}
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
                <span
                  className="signal-disclosure"
                  aria-hidden="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({ type: 'expand', backend: backend.path, open: !expanded });
                  }}
                >
                  {expanded ? '▼' : '▶'}
                </span>
                <span className="signal-grow">{backend.name}</span>
                <BackendState state={backend.state} />
              </button>
              {expanded &&
                PLACES.filter((place) => available(place, backend, roleFor(backend.path))).map(
                  (place) => (
                    <button
                      key={place}
                      type="button"
                      className="signal-side-item signal-sub"
                      aria-current={selected && state.route.place === place ? 'page' : undefined}
                      onClick={() => {
                        dispatch({ type: 'open', backend: backend.path, place });
                      }}
                      onKeyDown={(e) => {
                        keyDown(e, backend);
                      }}
                    >
                      <Icon name={place === 'settings' ? 'sliders' : place} />
                      {PLACE_NAMES[place]}
                      {place === 'endpoints' && <EndpointCount backend={backend} />}
                    </button>
                  ),
                )}
            </Fragment>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      {canCreate && (
        <div className="signal-side-foot">
          <button type="button" className="signal-quiet" onClick={onCreate}>
            <span aria-hidden="true">＋</span> New backend
          </button>
        </div>
      )}
      <ContextMenu
        label={menu?.backend.name ?? 'Backend actions'}
        position={menu?.position ?? null}
        returnFocus={menu?.returnFocus}
        onClose={() => {
          setMenu(null);
        }}
        items={menu ? menuItems(menu.backend) : []}
      />
    </nav>
  );
}
