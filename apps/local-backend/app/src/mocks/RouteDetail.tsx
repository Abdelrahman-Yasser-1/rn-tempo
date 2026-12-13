import { useEffect, type Ref } from 'react';

import type { Definition, EndpointDef, Scenarios } from '../api/types';
import { TabPanel, Tabs, type TabItem, type TabLabels } from '../components/Tabs';
import { Tip } from '../guide/Tip';
import { Write } from '../hooks/team';
import { faultsSummary } from '../lib/endpointFaults';
import { ScenarioPicker } from '../tabs/Endpoints';
import { TryIt } from '../tabs/TryIt';
import { SchemaView } from '../ui/SchemaView';
import { RequestTab } from './RequestTab';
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

/** Whether the Checks view applies: the backend has a linked OpenAPI file and the route has request schemas from it. */
export function hasChecks(endpoint: EndpointDef, spec: string | null): boolean {
  if (spec === null || endpoint.type !== 'static') return false;
  const request = endpoint.request;
  return request?.params !== undefined || request?.query !== undefined || request?.body !== undefined;
}

/** The views a route has: Try it only where a request can be sent, Checks only with a linked OpenAPI file. */
export function detailTabs(endpoint: EndpointDef, spec: string | null): DetailTab[] {
  return ['request', 'responses', ...(isLive(endpoint) ? [] : ['try' as const]), ...(hasChecks(endpoint, spec) ? ['checks' as const] : [])];
}

/** Responses, until E3 rebuilds it: the scenario selector and the documented responses with their schemas and examples. */
function ResponsesView({ backend, endpoint, scenarios }: { backend: string; endpoint: EndpointDef; scenarios: Scenarios | undefined }) {
  const entries = Object.entries(endpoint.scenarios ?? {});
  const faults = faultsSummary(endpoint.faults);
  return (
    <div className="mocks-view">
      {scenarios === undefined ? null : (
        <div className="mocks-row-line">
          <span className="mocks-label">Your app gets</span>
          <Write>
            <ScenarioPicker backend={backend} endpoint={endpoint} scenarios={scenarios} />
          </Write>
        </div>
      )}
      {faults === null ? null : <p className="mocks-muted" aria-label="Endpoint faults">{faults}</p>}
      {entries.length === 0 ? <p className="mocks-muted">No scenarios yet: the route sends its normal response.</p> : null}
      {entries.map(([name, scenario]) => (
        <div key={name} className="scenario-doc" role="group" aria-label={`Response ${name}`}>
          <p>
            <code>{name}</code> <span className="badge">{scenario.status ?? 200}</span> {scenario.description ?? ''}
          </p>
          {scenario.schema === undefined ? null : <SchemaView schema={scenario.schema} label={`Schema of ${name}`} />}
          {scenario.body === undefined ? null : (
            <details>
              <summary>Example</summary>
              <pre className="logbox">{JSON.stringify(scenario.body, null, 2)}</pre>
            </details>
          )}
        </div>
      ))}
    </div>
  );
}

const SETTING_WORDS = { log: 'answered as usual and noted in Traffic', reject: 'refused with 400, naming the wrong fields' } as const;

/** Checks, until E4 rebuilds it: the request schemas from the linked OpenAPI file and what happens to a request that breaks them. */
function ChecksView({ endpoint, definition, spec }: { endpoint: EndpointDef; definition: Definition; spec: string }) {
  if (endpoint.type !== 'static') return null;
  const request = endpoint.request;
  const own = request?.invalidRequests;
  const setting = own === undefined || own === 'inherit' ? (definition.invalidRequests ?? 'log') : own;
  return (
    <div className="mocks-view">
      <h3 className="mocks-label">Request validation</h3>
      <p>
        Requests are checked against the schemas from <span className="mocks-mono">{spec}</span>. One that does not match is {SETTING_WORDS[setting]}
        {own === undefined || own === 'inherit' ? ', as the backend is set.' : ' (set on this route).'}
      </p>
      {request?.params === undefined ? null : <SchemaView schema={request.params} label="Path parameters" />}
      {request?.query === undefined ? null : <SchemaView schema={request.query} label="Query" />}
      {request?.body === undefined ? null : <SchemaView schema={request.body} label={request.bodyRequired === true ? 'Body (required)' : 'Body'} />}
    </div>
  );
}

export interface RouteDetailProps {
  backend: string;
  endpoint: EndpointDef;
  definition: Definition;
  scenarios: Scenarios | undefined;
  spec: string | null;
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
}

const hitsWord = (count: number): string => `${count.toLocaleString()} ${count === 1 ? 'hit' : 'hits'}`;

/** The selected route (E2): its heading and actions, then Request, Responses, Try it and Checks as a segmented control. */
export function RouteDetail({
  backend,
  endpoint,
  definition,
  scenarios,
  spec,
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
}: RouteDetailProps) {
  const tabs = detailTabs(endpoint, spec);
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
            <ResponsesView backend={backend} endpoint={endpoint} scenarios={scenarios} />
          ) : id === 'try' ? (
            <TryIt key={`${endpoint.id}:${String(sends)}`} backend={backend} endpoint={endpoint} sendOnOpen={sendPending} />
          ) : spec === null ? null : (
            <ChecksView endpoint={endpoint} definition={definition} spec={spec} />
          )}
        </TabPanel>
      ))}
    </section>
  );
}
