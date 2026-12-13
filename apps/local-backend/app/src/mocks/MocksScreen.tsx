import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { BackendStatus, Definition, EndpointDef, Scenarios, Stats } from '../api/types';
import { ContextMenu, menuPosition, type MenuItem, type MenuPosition } from '../components/ContextMenu';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { Tip } from '../guide/Tip';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useMe, useRole, Write } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { EndpointDetailBody } from '../tabs/EndpointDetail';
import { EndpointDialog } from '../tabs/EndpointDialog';
import { ScenarioPicker } from '../tabs/Endpoints';
import { ExportMenu } from '../tabs/ExportMenu';
import { GraphqlRunner } from '../tabs/GraphqlRunner';
import { ImportDialog } from '../tabs/ImportDialog';
import { LivePanel } from '../tabs/LivePanel';
import { TryIt } from '../tabs/TryIt';
import { curlFor, endpointUrl, isLive, KIND_LABELS, linkedSpec, statFor, statusTone } from './routes';
import './mocks.css';

type Dialog = { kind: 'add' } | { kind: 'edit'; endpoint: EndpointDef } | { kind: 'copy'; endpoint: EndpointDef };
type Menu = { endpoint: EndpointDef; position: MenuPosition; returnFocus: HTMLElement };

const methodClass = (method: string): string => `mocks-method ${method.toLowerCase()}`;
const hitsWord = (count: number): string => `${count.toLocaleString()} ${count === 1 ? 'hit' : 'hits'}`;

/** The Mocks place (E1, E8): the routes of a running backend with their hits and last status, and the selected route beside them. */
export function MocksScreen({ backend }: { backend: BackendStatus }) {
  const path = backend.path;
  const api = useApi();
  const me = useMe();
  const role = useRole();
  const { addToast } = useToast();
  const refresh = useRefresh(path);
  const definition = useAdminQuery<Definition>(path, '/definition');
  const scenarios = useAdminQuery<Scenarios>(path, '/scenarios');
  const stats = useAdminQuery<Stats>(path, '/stats', { refetchInterval: 3000 });
  const [chosen, setChosen] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [importing, setImporting] = useState(false);
  const [live, setLive] = useState<EndpointDef | null>(null);
  const [runner, setRunner] = useState<EndpointDef | null>(null);
  /** Counts the Sends from the menu: each one mounts a fresh Try it that sends at once. */
  const [sends, setSends] = useState(0);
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
  if (definition.data === undefined) return <p className="muted" role="status">Loading the routes…</p>;
  const data = definition.data;
  const endpoints = data.endpoints ?? [];
  const selected = endpoints.find((endpoint) => endpoint.id === chosen) ?? endpoints[0];
  const spec = linkedSpec(data);
  const origin =
    api.team !== null
      ? `${me.data?.publicOrigin ?? window.location.origin}/b/${path}`
      : `${backend.scheme ?? 'http'}://localhost:${String(backend.port ?? data.port ?? 8443)}`;
  const urlOf = (endpoint: EndpointDef) => endpointUrl(origin, data, endpoint.path);
  const totalHits = endpoints.reduce((sum, endpoint) => sum + statFor(stats.data?.endpoints, endpoint.id).hits, 0);

  const copy = (text: string, done: string) => {
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(() => {
        addToast({ message: done });
      })
      .catch(report);
  };
  const send = (endpoint: EndpointDef) => {
    setChosen(endpoint.id);
    setSends((count) => count + 1);
  };
  const removeRoute = (endpoint: EndpointDef) => {
    const index = endpoints.indexOf(endpoint);
    const next = endpoints[index + 1] ?? endpoints[index - 1];
    if (selected?.id === endpoint.id) setChosen(next?.id ?? null);
    remove.mutate(endpoint);
  };
  const menuItems = (endpoint: EndpointDef): readonly MenuItem[] => {
    const blocked = canWrite ? undefined : 'An editor role is required';
    return [
      ...(isLive(endpoint)
        ? []
        : [{ id: 'send', label: 'Send', onSelect: () => { send(endpoint); } }]),
      { id: 'duplicate', label: 'Duplicate', disabledReason: blocked, onSelect: () => { setDialog({ kind: 'copy', endpoint }); } },
      { id: 'sep1', separator: true },
      { id: 'url', label: 'Copy URL', onSelect: () => { copy(urlOf(endpoint), 'Copied the URL.'); } },
      { id: 'curl', label: 'Copy as cURL', onSelect: () => { copy(curlFor(endpoint, urlOf(endpoint)), 'Copied the cURL command.'); } },
      { id: 'sep2', separator: true },
      { id: 'delete', label: 'Delete', danger: true, disabledReason: blocked, onSelect: () => { removeRoute(endpoint); } },
    ];
  };
  const openMenu = (endpoint: EndpointDef, element: HTMLElement, position = menuPosition(element)) => {
    setChosen(endpoint.id);
    setMenu({ endpoint, position, returnFocus: element });
  };
  const rowKey = (event: KeyboardEvent<HTMLDivElement>, endpoint: EndpointDef) => {
    const index = endpoints.indexOf(endpoint);
    const move = (target: EndpointDef | undefined) => {
      if (target === undefined) return;
      event.preventDefault();
      setChosen(target.id);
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

  const selectedStat = selected === undefined ? null : statFor(stats.data?.endpoints, selected.id);
  return (
    <div className="mocks">
      <aside className="mocks-routes" aria-labelledby="mocks-routes-title">
        <div className="mocks-routes-head">
          <h2 id="mocks-routes-title">Routes</h2>
          <span className="mocks-count">{endpoints.length}</span>
          <Write>
            <button type="button" className="mocks-add" aria-label="New route" onClick={() => { setDialog({ kind: 'add' }); }}>
              +
            </button>
          </Write>
        </div>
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
              return (
                <div
                  key={endpoint.id}
                  role="option"
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  data-route={endpoint.id}
                  aria-label={`${endpoint.method} ${endpoint.path}, ${hitsWord(hits)}${last === null ? '' : `, last status ${String(last)}`}`}
                  className="mocks-row"
                  onClick={(event) => {
                    event.currentTarget.focus();
                    setChosen(endpoint.id);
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
                </div>
              );
            })}
          </div>
        )}
      </aside>
      <div className="mocks-main">
        <div className="mocks-head">
          <div>
            <div className="mocks-title" aria-hidden="true">Mocks</div>
            <p className="mocks-sub">
              {data.name} · {endpoints.length === 0 ? 'no routes yet' : `${String(endpoints.length)} ${endpoints.length === 1 ? 'route' : 'routes'} · ${hitsWord(totalHits)} since it started`}
            </p>
            {spec === null ? null : <p className="mocks-sub mocks-spec">{spec} linked</p>}
          </div>
          {endpoints.length === 0 ? null : (
            <div className="mocks-actions">
              <ExportMenu backend={path} name={data.name} />
              <Write>
                <button type="button" onClick={() => { setImporting(true); }}>Import a file…</button>
              </Write>
              <Write>
                <button type="button" className="primary" onClick={() => { setDialog({ kind: 'add' }); }}>New route</button>
              </Write>
            </div>
          )}
        </div>
        {selected === undefined ? (
          <div className="mocks-empty">
            <EmptyState
              icon={<span className="mocks-empty-icon">◇</span>}
              title="Nothing is mocked yet"
              text="Import an OpenAPI file, a Postman collection or a HAR, and every operation becomes a route with its example responses."
              {...(canWrite
                ? {
                    primaryAction: { label: 'Import a file…', onClick: () => { setImporting(true); } },
                    secondaryAction: { label: 'New route', onClick: () => { setDialog({ kind: 'add' }); } },
                  }
                : {})}
            />
          </div>
        ) : (
          <section className="mocks-detail" aria-labelledby="mocks-detail-title">
            <div className="mocks-detail-head">
              <h2 id="mocks-detail-title" tabIndex={-1} ref={detailHeading}>
                <span className={methodClass(selected.method)}>{selected.method}</span> <span className="mocks-path">{selected.path}</span>
              </h2>
              <span className="mocks-muted">
                {KIND_LABELS[selected.type]}
                {selected.auth === 'bearer' ? ' · Needs sign-in' : ''}
                {selectedStat === null ? '' : ` · ${hitsWord(selectedStat.hits)}`}
                {selectedStat === null || selectedStat.last === null ? '' : ` · last status ${String(selectedStat.last)}`}
              </span>
              <div className="mocks-actions">
                {scenarios.data === undefined ? null : (
                  <Write>
                    <ScenarioPicker backend={path} endpoint={selected} scenarios={scenarios.data} />
                  </Write>
                )}
                {selected.type === 'graphql' ? (
                  <button type="button" aria-label={`Query ${selected.path}`} onClick={() => { setRunner(selected); }}>Query</button>
                ) : null}
                {isLive(selected) ? (
                  <button type="button" aria-label={`Live ${selected.path}`} onClick={() => { setLive(selected); }}>Live</button>
                ) : null}
                <Write>
                  <button type="button" aria-label={`Edit ${selected.method} ${selected.path}`} onClick={() => { setDialog({ kind: 'edit', endpoint: selected }); }}>
                    Edit
                  </button>
                </Write>
              </div>
            </div>
            <Tip id="mocks-routes" screen="endpoints">Right-click a route, or press Shift+F10, to send it, copy its URL or cURL, duplicate it or delete it.</Tip>
            <EndpointDetailBody endpoint={selected} />
            {isLive(selected) ? null : (
              <TryIt key={`${selected.id}:${String(sends)}`} backend={path} endpoint={selected} sendOnOpen={sends > 0} />
            )}
          </section>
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
      {runner === null ? null : <GraphqlRunner key={runner.id} backend={path} endpoint={runner} onClose={() => { setRunner(null); }} />}
      {live === null ? null : <LivePanel key={live.id} backend={path} endpoint={live} onClose={() => { setLive(null); }} />}
      {dialog === null ? null : (
        <EndpointDialog
          backend={path}
          collections={data.collections ?? []}
          existingIds={new Set(endpoints.map((endpoint) => endpoint.id))}
          templates={data.responseTemplates ?? {}}
          {...(dialog.kind === 'add' ? {} : { endpoint: dialog.endpoint, copy: dialog.kind === 'copy' })}
          onClose={() => {
            setDialog(null);
          }}
          onSaved={() => {
            setDialog(null);
            void refresh();
          }}
        />
      )}
      {importing ? (
        <ImportDialog
          backend={path}
          onClose={() => {
            setImporting(false);
          }}
          onDone={(result) => {
            setImporting(false);
            const { added, removed, taken, merged } = result.applied;
            addToast({ message: `Imported: ${String(added.length)} added, ${String(taken.length + merged.length)} changed, ${String(removed.length)} removed.` });
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}
