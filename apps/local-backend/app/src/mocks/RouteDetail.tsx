import { useEffect, type Ref } from 'react';

import type { Definition, EndpointDef, Scenarios } from '../api/types';
import { TabPanel, Tabs, type TabItem, type TabLabels } from '../components/Tabs';
import { Tip } from '../guide/Tip';
import { Write } from '../hooks/team';
import { CaptureView } from './CaptureView';
import { ChecksTab } from './ChecksTab';
import { GraphqlView } from './GraphqlView';
import { KIND_VIEW_TITLES, kindOf } from './kinds';
import { LiveView } from './LiveView';
import { RequestTab } from './RequestTab';
import { ResponsesTab } from './ResponsesTab';
import { TryItTab } from './TryItTab';
import { endpointUrl, KIND_LABELS } from './routes';

/** `kind` is the route kind's own view (E7): Query, Live or Captured. */
export type DetailTab = 'kind' | 'request' | 'responses' | 'try' | 'checks';

const TAB_TITLES: Record<Exclude<DetailTab, 'kind'>, string> = { request: 'Request', responses: 'Responses', try: 'Try it', checks: 'Checks' };
const LABELS: TabLabels = {
  list: 'Route views',
  more: 'More views',
  close: (title) => `Close ${title}`,
  menu: (title) => `${title} actions`,
  closeTab: 'Close',
  closeOthers: 'Close others',
  closeAll: 'Close all',
  pin: 'Pin',
  unpin: 'Unpin',
  pinnedReason: 'Always shown',
  running: 'Running',
  unsaved: 'Unsaved changes',
};
const none = () => undefined;

/** Whether the Checks view applies: the engine checks requests against a linked OpenAPI file on fixed-response routes only. */
export const hasChecks = (endpoint: EndpointDef): boolean => endpoint.type === 'static';

/**
 * The views a route has. GraphQL, WebSocket, server events and capture routes open on their own view in place of Try it
 * (a capture route answers one fixed response, so it has no Responses); Checks on the routes the engine can check.
 */
export function detailTabs(endpoint: EndpointDef): DetailTab[] {
  const kind = kindOf(endpoint);
  if (kind !== null) return kind === 'capture' ? ['kind', 'request'] : ['kind', 'request', 'responses'];
  return ['request', 'responses', 'try', ...(hasChecks(endpoint) ? ['checks' as const] : [])];
}

/** The title of a view of this route. */
export const tabTitle = (endpoint: EndpointDef, id: DetailTab): string => {
  const kind = kindOf(endpoint);
  return id === 'kind' ? (kind === null ? '' : KIND_VIEW_TITLES[kind]) : TAB_TITLES[id];
};

export interface RouteDetailProps {
  backend: string;
  endpoint: EndpointDef;
  definition: Definition;
  scenarios: Scenarios | undefined;
  spec: string | null;
  /** The backend's address as the app reaches it, before the base path. */
  origin: string;
  /** The view picked; null, or one this route lacks, shows the route's first view. */
  tab: DetailTab | null;
  onTab: (tab: DetailTab) => void;
  /** Counts the Sends from the menu: each one mounts a fresh Try it. */
  sends: number;
  /** A Send from the menu waits for this route's Try it to show; `onSendStarted` clears it once it sent. */
  sendPending: boolean;
  onSendStarted: () => void;
  canWrite: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onEdit: () => void;
  onSaved: () => Promise<void>;
  onOpenTable?: (collection: string) => void;
  /** Opens Import a file, from Checks when no OpenAPI file is linked. */
  onImport?: () => void;
}

/**
 * Whether a route's summary says more than its method and path. Short summaries ("List products" under GET /products,
 * "Sign in" under /auth/login) only name the operation, so the detail leaves them out (UX-7).
 */
export const describes = (summary: string | undefined): summary is string =>
  summary !== undefined && summary.trim().split(/\s+/).length > 4;

/** The selected route (E2): its heading and actions, then Request, Responses, Try it (E4) and Checks as a segmented control. */
export function RouteDetail({
  backend,
  endpoint,
  definition,
  scenarios,
  spec,
  origin,
  tab,
  onTab,
  sends,
  sendPending,
  onSendStarted,
  canWrite,
  headingRef,
  onEdit,
  onSaved,
  onOpenTable,
  onImport,
}: RouteDetailProps) {
  const tabs = detailTabs(endpoint);
  const active = tab !== null && tabs.includes(tab) ? tab : (tabs[0] ?? 'request');
  const items: TabItem[] = tabs.map((id) => ({ id, title: tabTitle(endpoint, id) }));
  const kind = kindOf(endpoint);
  const basePath = typeof definition.basePath === 'string' ? definition.basePath : undefined;
  const url = endpointUrl(origin, definition, endpoint.path);
  const method = endpoint.method.toLowerCase();
  // Try it sends in its own effect, which runs before this one, so the Send is used once and a later visit does not repeat it.
  useEffect(() => {
    if (sendPending && active === 'try') onSendStarted();
  }, [sendPending, active, onSendStarted]);
  return (
    <section className="mocks-detail" aria-labelledby="mocks-detail-title">
      <div className="mocks-detail-head">
        <h2 id="mocks-detail-title" tabIndex={-1} ref={headingRef}>
          <span className={`mocks-method ${method}`}>{endpoint.method}</span> <span className="mocks-path">{endpoint.path}</span>
        </h2>
        {/* Only the kind: the hits and the last status are on the route's row already (UX-7). */}
        <span className="mocks-muted">
          {kind === 'capture' ? 'Capture' : KIND_LABELS[endpoint.type]}
          {endpoint.auth === 'bearer' ? ' · Needs sign-in' : ''}
        </span>
        <div className="mocks-detail-tabs">
          <Tabs
            id="mocks-route"
            variant="segmented"
            fixed
            tabs={items}
            activeId={active}
            labels={LABELS}
            onActivate={(id) => { onTab(id as DetailTab); }}
            onClose={none}
            onPin={none}
            onReorder={none}
          />
        </div>
        <div className="mocks-actions">
          <Write>
            <button type="button" aria-label={`Edit ${endpoint.method} ${endpoint.path}`} onClick={onEdit}>
              Edit
            </button>
          </Write>
        </div>
      </div>
      {describes(endpoint.summary) ? <p className="mocks-summary">{endpoint.summary}</p> : null}
      <Tip id="mocks-routes" screen="endpoints">Right-click a route, or press Shift+F10, to send it, copy its URL or cURL, duplicate it or delete it.</Tip>
      {tabs.map((id) => (
        <TabPanel key={id} groupId="mocks-route" tabId={id} active={id === active}>
          {id !== active ? null : id === 'kind' ? (
            kind === 'graphql' ? (
              <GraphqlView key={endpoint.id} backend={backend} endpoint={endpoint} url={url} basePath={basePath} canWrite={canWrite} />
            ) : kind === 'capture' ? (
              <CaptureView key={endpoint.id} backend={backend} endpoint={endpoint} url={url} canWrite={canWrite} />
            ) : kind === null ? null : (
              <LiveView key={endpoint.id} backend={backend} endpoint={endpoint} kind={kind} url={url} canWrite={canWrite} onSaved={onSaved} />
            )
          ) : id === 'request' ? (
            <RequestTab
              key={endpoint.id}
              backend={backend}
              endpoint={endpoint}
              collections={definition.collections ?? []}
              canWrite={canWrite}
              onSaved={onSaved}
              {...(onOpenTable === undefined ? {} : { onOpenTable })}
            />
          ) : id === 'responses' ? (
            <ResponsesTab
              key={endpoint.id}
              backend={backend}
              endpoint={endpoint}
              collections={definition.collections ?? []}
              scenarios={scenarios}
              canWrite={canWrite}
              onSaved={onSaved}
            />
          ) : id === 'try' ? (
            <TryItTab
              key={`${endpoint.id}:${String(sends)}`}
              backend={backend}
              endpoint={endpoint}
              origin={origin}
              basePath={basePath}
              canWrite={canWrite}
              sendOnOpen={sendPending}
              onSaved={onSaved}
              onOpenResponses={() => { onTab('responses'); }}
            />
          ) : (
            <ChecksTab
              key={endpoint.id}
              backend={backend}
              endpoint={endpoint}
              definition={definition}
              spec={spec}
              canWrite={canWrite}
              onSaved={onSaved}
              {...(onImport === undefined ? {} : { onImport })}
            />
          )}
        </TabPanel>
      ))}
    </section>
  );
}
