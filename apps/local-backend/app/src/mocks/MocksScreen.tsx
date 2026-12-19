import { useMutation } from '@tanstack/react-query';
import { useCallback, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { BackendStatus, Definition, EndpointDef, Scenarios, Stats } from '../api/types';
import { ContextMenu, menuPosition, type MenuItem, type MenuPosition } from '../components/ContextMenu';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useMe, useRole, Write } from '../hooks/team';
import { useTrust } from '../hooks/trust';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { ExportMenu } from '../tabs/ExportMenu';
import { AddRoutes, EditRoute, isCurl, type AddTab } from './AddRoutes';
import { kindOf } from './kinds';
import { RouteDetail, type DetailTab } from './RouteDetail';
import { curlFor, endpointUrl, linkedSpec, statFor, statusTone } from './routes';
import './mocks.css';
import { Skeleton } from '../ui/Skeleton';

/** What the main column shows instead of the selected route: Add routes on one of its tabs, or a route's Edit or Duplicate form. */
type Panel = { kind: 'add'; tab: AddTab; curl?: string } | { kind: 'edit' | 'copy'; endpoint: EndpointDef };
type Menu = { endpoint: EndpointDef; position: MenuPosition; returnFocus: HTMLElement };

const methodClass = (method: string): string => `mocks-method ${method.toLowerCase()}`;
const hitsWord = (count: number): string => `${count.toLocaleString()} ${count === 1 ? 'hit' : 'hits'}`;

/**
 * The Mocks place (E1, E2, E8): the routes of a running backend with their hits and last status, and the selected route
 * beside them, or Add routes (E6) in its place. Pasting a cURL command in Mocks opens Add routes on Paste cURL, already
 * read. `onOpenTable` opens a collection's table in the Content place.
 */
export function MocksScreen({
  backend,
  onOpenTable,
  routesHidden = false,
  onToggleRoutes,
}: {
  backend: BackendStatus;
  onOpenTable?: (collection: string) => void;
  /** The routes column folds away (⌃⌘S or its button) instead of stacking above the route (UX-11). */
  routesHidden?: boolean;
  onToggleRoutes?: () => void;
}) {
  const path = backend.path;
  const api = useApi();
  const me = useMe();
  const role = useRole();
  const trust = useTrust(backend, role === 'owner');
  const { addToast } = useToast();
  const refresh = useRefresh(path);
  const definition = useAdminQuery<Definition>(path, '/definition');
  const scenarios = useAdminQuery<Scenarios>(path, '/scenarios');
  const stats = useAdminQuery<Stats>(path, '/stats', { refetchInterval: 3000 });
  const [chosen, setChosen] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  /** The view picked; null shows the route's first view (its own view for a GraphQL, live or capture route). */
  const [tab, setTab] = useState<DetailTab | null>(null);
  /** Counts the Sends from the menu: each one mounts a fresh Try it. */
  const [sends, setSends] = useState(0);
  /** The route a Send from the menu is waiting to send, until its Try it has sent it. */
  const [pendingSend, setPendingSend] = useState<string | null>(null);
  const sendStarted = useCallback(() => {
    setPendingSend(null);
  }, []);
  const list = useRef<HTMLDivElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const canWrite = atLeast(role, 'editor');

  const report = (error: unknown) => {
    addToast({ message: errorMessage(error), tone: 'error' });
  };
  const restore = useMutation({
    mutationFn: (endpoint: EndpointDef) => adminSend(api, path, 'POST', '/endpoints', endpoint),
    onSuccess: async (_value, endpoint) => {
      setChosen(endpoint.id);
      await refresh();
    },
    onError: report,
  });
  const remove = useMutation({
    mutationFn: (endpoint: EndpointDef) => adminSend(api, path, 'DELETE', `/endpoints/${encodeURIComponent(endpoint.id)}`),
    onSuccess: async (_value, endpoint) => {
      await refresh();
      addToast({
        message: `Deleted ${endpoint.method} ${endpoint.path}.`,
        duration: 8000,
        undo: {
          label: 'Undo',
          onClick: () => {
            restore.mutate(endpoint);
          },
        },
      });
    },
    onError: report,
  });

  if (definition.isError) return <ErrorNote error={definition.error} />;
  if (definition.data === undefined) return <Skeleton label="Reading the routes" variant="list" />;
  const data = definition.data;
  const endpoints = data.endpoints ?? [];
  const selected = endpoints.find((endpoint) => endpoint.id === chosen) ?? endpoints[0];
  const spec = linkedSpec(data);
  const origin =
    api.team !== null
      ? `${me.data?.publicOrigin ?? window.location.origin}/b/${path}`
      : `${backend.scheme ?? 'http'}://localhost:${String(backend.port ?? data.port ?? 8443)}`;
  const urlOf = (endpoint: EndpointDef) => endpointUrl(origin, data, endpoint.path);
  /** The scenario a route is pinned to with Make live, as the row shows it (UX-6). */
  const pinOf = (endpoint: EndpointDef): { label: string; tone: string } | null => {
    const name = scenarios.data?.active[endpoint.id];
    if (name === undefined) return null;
    const status = endpoint.scenarios?.[name]?.status;
    return { label: status === undefined ? name : `${name} ${String(status)}`, tone: statusTone(status ?? 200) };
  };
  const pinnedCount = endpoints.filter((endpoint) => scenarios.data?.active[endpoint.id] !== undefined).length;
  const totalHits = endpoints.reduce((sum, endpoint) => sum + statFor(stats.data?.endpoints, endpoint.id).hits, 0);

  const copy = (text: string, done: string) => {
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => {
        addToast({ message: done });
      })
      .catch(report);
  };
  /** Selects a route; a GraphQL, live or capture route opens on its own view. */
  const select = (endpoint: EndpointDef | undefined) => {
    if (endpoint !== undefined && endpoint.id !== selected?.id && kindOf(endpoint) !== null) setTab('kind');
    setChosen(endpoint?.id ?? null);
  };
  const send = (endpoint: EndpointDef) => {
    setChosen(endpoint.id);
    setSends((count) => count + 1);
    setPendingSend(endpoint.id);
    setTab('try');
  };
  const removeRoute = (endpoint: EndpointDef) => {
    if (panel !== null && panel.kind !== 'add' && panel.endpoint.id === endpoint.id) setPanel(null);
    const index = endpoints.indexOf(endpoint);
    const next = endpoints[index + 1] ?? endpoints[index - 1];
    if (selected?.id === endpoint.id) select(next);
    remove.mutate(endpoint);
  };
  const menuItems = (endpoint: EndpointDef): readonly MenuItem[] => {
    const blocked = canWrite ? undefined : 'An editor role is required';
    return [
      ...(kindOf(endpoint) !== null
        ? []
        : [{ id: 'send', label: 'Send', onSelect: () => { send(endpoint); } }]),
      { id: 'duplicate', label: 'Duplicate', disabledReason: blocked, onSelect: () => { setPanel({ kind: 'copy', endpoint }); } },
      { id: 'sep1', separator: true },
      { id: 'url', label: 'Copy URL', onSelect: () => { copy(urlOf(endpoint), 'Copied the URL.'); } },
      { id: 'curl', label: 'Copy as cURL', onSelect: () => { copy(curlFor(endpoint, urlOf(endpoint)), 'Copied the cURL command.'); } },
      { id: 'sep2', separator: true },
      { id: 'delete', label: 'Delete', danger: true, disabledReason: blocked, onSelect: () => { removeRoute(endpoint); } },
    ];
  };
  const openMenu = (endpoint: EndpointDef, element: HTMLElement, position = menuPosition(element)) => {
    select(endpoint);
    setMenu({ endpoint, position, returnFocus: element });
  };
  const rowKey = (event: KeyboardEvent<HTMLDivElement>, endpoint: EndpointDef) => {
    const index = endpoints.indexOf(endpoint);
    const move = (target: EndpointDef | undefined) => {
      if (target === undefined) return;
      event.preventDefault();
      select(target);
      list.current?.querySelector<HTMLElement>(`[data-route="${CSS.escape(target.id)}"]`)?.focus();
    };
    if (event.key === 'ArrowDown') move(endpoints[index + 1]);
    else if (event.key === 'ArrowUp') move(endpoints[index - 1]);
    else if (event.key === 'Home') move(endpoints[0]);
    else if (event.key === 'End') move(endpoints.at(-1));
    else if (event.key === 'Enter') {
      event.preventDefault();
      setChosen(endpoint.id);
      detailHeading.current?.focus();
    } else if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
      event.preventDefault();
      openMenu(endpoint, event.currentTarget);
    }
  };

  const addRoutes = (tab: AddTab) => {
    setPanel({ kind: 'add', tab });
  };
  const saved = (id: string) => {
    setPanel(null);
    setChosen(id);
    void refresh();
  };
  // A cURL command pasted anywhere in Mocks, outside a field, opens Paste cURL with it already read.
  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (!canWrite) return;
    const target = event.target;
    if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]') !== null) return;
    const text = event.clipboardData.getData('text/plain');
    if (!isCurl(text)) return;
    event.preventDefault();
    setPanel({ kind: 'add', tab: 'curl', curl: text });
  };

  return (
    <div className="mocks" data-routes={routesHidden ? 'hidden' : 'shown'} onPaste={onPaste}>
      {routesHidden && onToggleRoutes ? (
        <div className="mocks-routes-strip">
          <button type="button" className="ghost" aria-label="Show routes" title="Show routes (⌃⌘S)" onClick={onToggleRoutes}>
            ›
          </button>
        </div>
      ) : null}
      <aside className="mocks-routes" aria-labelledby="mocks-routes-title" hidden={routesHidden}>
        <div className="mocks-routes-head">
          <h2 id="mocks-routes-title">Routes</h2>
          {/* The counts the place header used to repeat (UX-7). */}
          <span className="mocks-count">
            {endpoints.length}
            {endpoints.length === 0 ? '' : ` · ${hitsWord(totalHits)}`}
            {pinnedCount === 0 ? '' : ` · ${String(pinnedCount)} pinned`}
          </span>
          <span className="mocks-head-tools">
            {onToggleRoutes ? (
              <button type="button" className="ghost mocks-fold" aria-label="Hide routes" title="Hide routes (⌃⌘S)" onClick={onToggleRoutes}>
                ‹
              </button>
            ) : null}
            {endpoints.length === 0 ? null : (
              <ExportMenu
                backend={path}
                name={data.name}
                label="More route actions"
                text="⋯"
                className="mocks-more"
                before={canWrite ? [{ id: 'import', label: 'Import a file…' }] : []}
                onBefore={() => { addRoutes('import'); }}
              />
            )}
            <Write>
              <button type="button" className="mocks-add" aria-label="New route" title="New route" onClick={() => { addRoutes('new'); }}>
                +
              </button>
            </Write>
          </span>
        </div>
        {spec === null ? null : <p className="mocks-spec">{spec} linked</p>}
        {endpoints.length === 0 ? (
          <div className="mocks-routes-empty">
            <p>No routes</p>
            <p className="mocks-muted">Routes appear here with their hits.</p>
          </div>
        ) : (
          <div className="mocks-list" role="listbox" aria-label="Routes" ref={list}>
            {endpoints.map((endpoint) => {
              const { hits, last } = statFor(stats.data?.endpoints, endpoint.id);
              const on = endpoint.id === selected?.id;
              const pin = pinOf(endpoint);
              const blocked = trust.blocked && endpoint.type === 'handler';
              return (
                <div
                  key={endpoint.id}
                  role="option"
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  data-route={endpoint.id}
                  aria-label={`${endpoint.method} ${endpoint.path}, ${hitsWord(hits)}${last === null ? '' : `, last status ${String(last)}`}${pin === null ? '' : `, pinned ${pin.label}`}${blocked ? ', blocked until trusted' : ''}`}
                  className="mocks-row"
                  onClick={(event) => {
                    event.currentTarget.focus();
                    select(endpoint);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.currentTarget.focus();
                    openMenu(endpoint, event.currentTarget, { x: event.clientX, y: event.clientY });
                  }}
                  onKeyDown={(event) => {
                    rowKey(event, endpoint);
                  }}
                >
                  <span className={methodClass(endpoint.method)} aria-hidden="true">{endpoint.method === 'DELETE' ? 'DEL' : endpoint.method}</span>
                  <span className="mocks-path" aria-hidden="true">{endpoint.path}</span>
                  <span className="mocks-stat" aria-hidden="true">
                    {last === null ? null : <span className={`mocks-status ${statusTone(last)}`}>{last}</span>}
                    <span className="mocks-hits">{hits}</span>
                  </span>
                  {blocked ? (
                    <span className="mocks-pin warn" aria-hidden="true">
                      Blocked until trusted
                    </span>
                  ) : null}
                  {pin === null ? null : (
                    <span className={`mocks-pin ${pin.tone}`} aria-hidden="true">
                      {pin.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </aside>
      <div className="mocks-main">
        {panel !== null && panel.kind === 'add' ? (
          <AddRoutes
            backend={path}
            definition={data}
            tab={panel.tab}
            {...(panel.curl === undefined ? {} : { curl: panel.curl })}
            onTab={(tab) => { setPanel({ kind: 'add', tab, ...(tab === 'curl' && panel.curl !== undefined ? { curl: panel.curl } : {}) }); }}
            onClose={() => { setPanel(null); }}
            onAdded={saved}
            onImported={(result) => {
              setPanel(null);
              const { added, removed, taken, merged } = result.applied;
              addToast({ message: `Imported: ${String(added.length)} added, ${String(taken.length + merged.length)} changed, ${String(removed.length)} removed.` });
              void refresh();
            }}
          />
        ) : panel !== null ? (
          <EditRoute backend={path} definition={data} mode={panel} onClose={() => { setPanel(null); }} onSaved={saved} />
        ) : selected === undefined ? (
          <div className="mocks-empty">
            <EmptyState
              icon={<span className="mocks-empty-icon">◇</span>}
              title="Nothing is mocked yet"
              text="Import an OpenAPI file, a Postman collection or a HAR, and every operation becomes a route with its example responses."
              {...(canWrite
                ? {
                    primaryAction: { label: 'Import a file…', onClick: () => { addRoutes('import'); } },
                    secondaryAction: { label: 'New route', onClick: () => { addRoutes('new'); } },
                  }
                : {})}
            />
          </div>
        ) : (
          <RouteDetail
            backend={path}
            endpoint={selected}
            definition={data}
            scenarios={scenarios.data}
            spec={spec}
            origin={origin}
            tab={tab}
            onTab={setTab}
            sends={sends}
            sendPending={pendingSend === selected.id}
            onSendStarted={sendStarted}
            canWrite={canWrite}
            headingRef={detailHeading}
            onEdit={() => { setPanel({ kind: 'edit', endpoint: selected }); }}
            onSaved={refresh}
            onImport={() => { addRoutes('import'); }}
            {...(onOpenTable === undefined ? {} : { onOpenTable })}
          />
        )}
      </div>
      <ContextMenu
        label={menu === null ? 'Route actions' : `Actions for ${menu.endpoint.method} ${menu.endpoint.path}`}
        items={menu === null ? [] : menuItems(menu.endpoint)}
        position={menu?.position ?? null}
        returnFocus={menu?.returnFocus}
        onClose={() => {
          setMenu(null);
        }}
      />
    </div>
  );
}
