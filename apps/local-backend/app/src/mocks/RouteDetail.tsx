import { useEffect, type Ref } from 'react';

import type { Definition, EndpointDef, Scenarios } from '../api/types';
import { TabPanel, Tabs, type TabItem, type TabLabels } from '../components/Tabs';
import { Tip } from '../guide/Tip';
import { Write } from '../hooks/team';
import { ChecksTab } from './ChecksTab';
import { RequestTab } from './RequestTab';
import { ResponsesTab } from './ResponsesTab';
import { TryItTab } from './TryItTab';
import { isLive, KIND_LABELS } from './routes';

export type DetailTab = 'request' | 'responses' | 'try' | 'checks';

const TAB_TITLES: Record<DetailTab, string> = { request: 'Request', responses: 'Responses', try: 'Try it', checks: 'Checks' };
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

/** The views a route has: Try it only where a request can be sent, Checks on the routes the engine can check. */
export function detailTabs(endpoint: EndpointDef): DetailTab[] {
  return ['request', 'responses', ...(isLive(endpoint) ? [] : ['try' as const]), ...(hasChecks(endpoint) ? ['checks' as const] : [])];
}

export interface RouteDetailProps {
  backend: string;
  endpoint: EndpointDef;
  definition: Definition;
  scenarios: Scenarios | undefined;
  spec: string | null;
  /** The backend's address as the app reaches it, before the base path. */
  origin: string;
  /** The route's hits and last status, as the list shows them. */
  stat: { hits: number; last: number | null } | null;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  /** Counts the Sends from the menu: each one mounts a fresh Try it. */
  sends: number;
  /** A Send from the menu waits for this route's Try it to show; `onSendStarted` clears it once it sent. */
  sendPending: boolean;
  onSendStarted: () => void;
  canWrite: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onEdit: () => void;
  onQuery: () => void;
  onLive: () => void;
  onSaved: () => Promise<void>;
  onOpenTable?: (collection: string) => void;
  /** Opens Import a file, from Checks when no OpenAPI file is linked. */
  onImport?: () => void;
}

const hitsWord = (count: number): string => `${count.toLocaleString()} ${count === 1 ? 'hit' : 'hits'}`;

/** The selected route (E2): its heading and actions, then Request, Responses, Try it (E4) and Checks as a segmented control. */
export function RouteDetail({
  backend,
  endpoint,
  definition,
  scenarios,
  spec,
  origin,
  stat,
  tab,
  onTab,
  sends,
  sendPending,
  onSendStarted,
  canWrite,
  headingRef,
  onEdit,
  onQuery,
  onLive,
  onSaved,
  onOpenTable,
  onImport,
}: RouteDetailProps) {
  const tabs = detailTabs(endpoint);
  const active = tabs.includes(tab) ? tab : 'request';
  const items: TabItem[] = tabs.map((id) => ({ id, title: TAB_TITLES[id] }));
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
        <span className="mocks-muted">
          {KIND_LABELS[endpoint.type]}
          {endpoint.auth === 'bearer' ? ' · Needs sign-in' : ''}
          {stat === null ? '' : ` · ${hitsWord(stat.hits)}`}
          {stat === null || stat.last === null ? '' : ` · last status ${String(stat.last)}`}
        </span>
        <div className="mocks-actions">
          {endpoint.type === 'graphql' ? (
            <button type="button" aria-label={`Query ${endpoint.path}`} onClick={onQuery}>Query</button>
          ) : null}
          {isLive(endpoint) ? (
            <button type="button" aria-label={`Live ${endpoint.path}`} onClick={onLive}>Live</button>
          ) : null}
          <Write>
            <button type="button" aria-label={`Edit ${endpoint.method} ${endpoint.path}`} onClick={onEdit}>
              Edit
            </button>
          </Write>
        </div>
      </div>
      {endpoint.summary === undefined ? null : <p className="mocks-summary">{endpoint.summary}</p>}
      <Tip id="mocks-routes" screen="endpoints">Right-click a route, or press Shift+F10, to send it, copy its URL or cURL, duplicate it or delete it.</Tip>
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
      {tabs.map((id) => (
        <TabPanel key={id} groupId="mocks-route" tabId={id} active={id === active}>
          {id !== active ? null : id === 'request' ? (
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
              basePath={typeof definition.basePath === 'string' ? definition.basePath : undefined}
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
