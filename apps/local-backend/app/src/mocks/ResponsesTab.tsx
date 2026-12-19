import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { CollectionDef, DataPage, EndpointDef, Rotation, Scenarios } from '../api/types';
import { RadioGroup } from '../ui/controls';
import { ContextMenu, menuPosition, type MenuItem, type MenuPosition } from '../components/ContextMenu';
import { KeyValueTable, type KeyValueLabels, type KeyValueRow } from '../components/KeyValueTable';
import { useToast } from '../components/Toast';
import { HelpIcon } from '../guide/HelpIcon';
import { useAdminQuery } from '../hooks/lb';
import { faultsSummary } from '../lib/endpointFaults';
import { errorMessage } from '../lib/errors';
import { Checkbox, Switch } from '../ui/controls';
import { JsonEditor } from '../ui/JsonEditor';
import { SchemaView } from '../ui/SchemaView';
import {
  BUILTIN_SCENARIOS,
  canonical,
  chipDetail,
  CONDITION_PARTS,
  CONDITION_TESTS,
  crudPreview,
  delayText,
  draftOf,
  emptyCondition,
  emptyHeader,
  itemProblem,
  itemStatus,
  moveItem,
  needsValue,
  normalStatus,
  ownerFields,
  presetsFor,
  renameItem,
  responseProblems,
  savedKey,
  textFields,
  withResponses,
  type BodyKind,
  type ConditionRow,
  type CrudSettings,
  type FixedResponse,
  type Preset,
  type ResponsesDraft,
  type ScenarioItem,
  type ThenDraft,
} from './responses';
import { statusTone } from './routes';
import { Skeleton } from '../ui/Skeleton';

/** How a route's own scenarios answer (M20). Sequential starts again after the last one, and on restart or Reset rotation. */
const ROTATION_MODES: readonly { id: Rotation; name: string; about: string }[] = [
  { id: 'matching', name: 'Matching', about: 'The first scenario whose rules match.' },
  { id: 'sequential', name: 'Sequential', about: 'Each request gets the next scenario, then the first again.' },
  { id: 'random', name: 'Random', about: 'Each request gets one of the scenarios at random.' },
];

const NORMAL = 'normal';

const headerLabels = (what: string): KeyValueLabels => ({
  table: what,
  enabled: 'On',
  key: 'Name',
  value: 'Value',
  description: 'Note',
  add: '+ Add header',
  rowMenu: 'Header actions',
  delete: 'Remove',
  bulk: 'Bulk edit',
  bulkInput: `${what}, one per line as name: value`,
});

const PART_LABELS: Record<ConditionRow['part'], string> = { query: 'query', header: 'header', body: 'body', param: 'path param' };

/** The `when` conditions of a scenario, or of its "Then" hand-over, as an editable table. */
function ConditionsTable({ rows, label, editable, onChange }: { rows: readonly ConditionRow[]; label: string; editable: boolean; onChange: (rows: ConditionRow[]) => void }) {
  const change = (row: ConditionRow, patch: Partial<ConditionRow>) => {
    onChange(rows.map((item) => (item.key === row.key ? { ...item, ...patch } : item)));
  };
  return (
    <>
      <table className="mocks-table mocks-conditions" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Part</th>
            <th scope="col">Name</th>
            <th scope="col">Test</th>
            <th scope="col">Value</th>
            {editable ? <th scope="col"><span className="signal-sr-only">Remove</span></th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const n = String(index + 1);
            return editable ? (
              <tr key={row.key}>
                <td>
                  <select aria-label={`${label} ${n} part`} value={row.part} onChange={(event) => { change(row, { part: event.target.value as ConditionRow['part'] }); }}>
                    {CONDITION_PARTS.map((part) => <option key={part} value={part}>{PART_LABELS[part]}</option>)}
                  </select>
                </td>
                <td>
                  <input aria-label={`${label} ${n} name`} value={row.name} placeholder={row.part === 'body' ? '$.user.id' : 'Name'} onChange={(event) => { change(row, { name: event.target.value }); }} />
                </td>
                <td>
                  <select aria-label={`${label} ${n} test`} value={row.test} onChange={(event) => { change(row, { test: event.target.value as ConditionRow['test'] }); }}>
                    {CONDITION_TESTS.map((test) => <option key={test} value={test}>{test}</option>)}
                  </select>
                </td>
                <td>
                  {needsValue(row.test) ? (
                    <input aria-label={`${label} ${n} value`} value={row.value} placeholder={row.test === 'matches' ? 'Pattern' : 'Value'} onChange={(event) => { change(row, { value: event.target.value }); }} />
                  ) : (
                    <span className="mocks-muted" aria-label={`${label} ${n} value, not needed`}>—</span>
                  )}
                </td>
                <td>
                  <button type="button" className="mocks-icon" aria-label={`Remove ${label.toLowerCase()} ${n}`} onClick={() => { onChange(rows.filter((item) => item.key !== row.key)); }}>
                    ×
                  </button>
                </td>
              </tr>
            ) : (
              <tr key={row.key}>
                <td>{PART_LABELS[row.part]}</td>
                <td className="k">{row.name}</td>
                <td>{row.test}</td>
                <td className="v">{needsValue(row.test) ? row.value : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {editable ? (
        <button type="button" className="mocks-add-row" onClick={() => { onChange([...rows, emptyCondition()]); }}>
          + Add condition · all rows must match
        </button>
      ) : null}
    </>
  );
}

/** Response headers: the shared key-value table while editing, plain rows otherwise. */
function HeadersTable({ rows, label, editable, onChange }: { rows: readonly KeyValueRow[]; label: string; editable: boolean; onChange: (rows: KeyValueRow[]) => void }) {
  if (editable) return <KeyValueTable compact rows={rows} onChange={(next) => { onChange([...next]); }} createRow={emptyHeader} labels={headerLabels(label)} />;
  return (
    <table className="mocks-table" aria-label={label}>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td className="mocks-muted">No headers of its own.</td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.id}>
              <td className="k">{row.key}</td>
              <td className="v">{row.value}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

/** Where a route's normal body comes from, in a few words. */
function normalSource(endpoint: EndpointDef): string {
  switch (endpoint.type) {
    case 'crud':
      return `from the ${endpoint.collection} table`;
    case 'handler':
      return `runs ${endpoint.file}`;
    case 'static':
      return 'the body set under Normal';
    default:
      return 'built by the engine';
  }
}

const BODY_LABELS = (endpoint: EndpointDef): Record<BodyKind, string> => ({
  written: 'Written body',
  normal: endpoint.type === 'crud' ? 'From the table' : endpoint.type === 'handler' ? 'Runs code' : 'Normal response',
  none: 'No body',
});

interface ScenarioPanelProps {
  item: ScenarioItem;
  endpoint: EndpointDef;
  names: readonly string[];
  editable: boolean;
  onChange: (item: ScenarioItem) => void;
  onRename: (name: string) => void;
  /** Pins this saved scenario so every request gets it (UX-9). */
  onMakeLive?: () => void;
  /** Set while this scenario is the pinned one. */
  onStopPinning?: () => void;
  /** Opens the scenario's menu (Make live or Stop pinning, Delete) from the visible ⋯ (UX-8). */
  onMenu?: (trigger: HTMLElement) => void;
}

/** The selected scenario (E3): its name, "When the request…", "Then", and "Respond with" with its body and headers. */
function ScenarioPanel({ item, endpoint, names, editable, onChange, onRename, onMakeLive, onStopPinning, onMenu }: ScenarioPanelProps) {
  const set = (patch: Partial<ScenarioItem>) => {
    onChange({ ...item, ...patch });
  };
  const setThen = (patch: Partial<ThenDraft>) => {
    if (item.then !== null) set({ then: { ...item.then, ...patch } });
  };
  const problem = itemProblem(item, names);
  const status = Number(item.status);
  const choices = [...names.filter((name) => name.trim() !== '' && name !== item.name), ...Object.keys(BUILTIN_SCENARIOS).filter((name) => !names.includes(name))];
  const chosen = item.then?.scenario ?? '';
  const targets = chosen === '' || choices.includes(chosen) ? choices : [chosen, ...choices];
  const labels = BODY_LABELS(endpoint);
  const bodyText = item.bodyText;
  const bodyInvalid = item.body === 'written' && problem === 'the body is not valid JSON';
  return (
    <div className="mocks-responses" role="group" aria-label={`Scenario ${item.name}`}>
      <div className="mocks-request-col">
        <div className="mocks-name-line">
          <label className="mocks-field grow">
            <span>Name</span>
            <input aria-label="Scenario name" value={item.name} readOnly={!editable} onChange={(event) => { onRename(event.target.value); }} />
          </label>
          {onMakeLive === undefined ? null : (
            <button type="button" onClick={onMakeLive}>
              Make live
            </button>
          )}
          {onStopPinning === undefined ? null : (
            <button type="button" onClick={onStopPinning}>
              Stop pinning
            </button>
          )}
          {onMenu === undefined ? null : (
            <button
              type="button"
              className="ghost"
              aria-haspopup="menu"
              aria-label={`More actions for ${item.name}`}
              title="More actions (Shift+F10 on the chip, Del deletes)"
              onClick={(event) => { onMenu(event.currentTarget); }}
            >
              ⋯
            </button>
          )}
        </div>
        {item.extra.description === undefined ? null : <p className="mocks-muted">{item.extra.description}</p>}

        <h3 className="mocks-label">When the request…</h3>
        {item.when.length === 0 && !editable ? null : (
          <ConditionsTable rows={item.when} label="Condition" editable={editable} onChange={(when) => { set({ when }); }} />
        )}
        {item.when.length === 0 ? (
          <p className="mocks-muted">No conditions: this scenario responds only when it is picked, with Make live or the x-tempo-scenario header.</p>
        ) : null}

        <h3 className="mocks-label">Then</h3>
        <div className="mocks-then">
          <Switch
            checked={item.then !== null}
            label="Switch this route after responding"
            disabled={!editable}
            onChange={() => { set({ then: item.then === null ? { scenario: '', mode: 'after', after: '1', when: [] } : null }); }}
          />
          <span>After responding, switch this route to</span>
          <select aria-label="Then switch to" value={item.then?.scenario ?? ''} disabled={!editable || item.then === null} onChange={(event) => { setThen({ scenario: event.target.value }); }}>
            <option value="">the normal response</option>
            {targets.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        {item.then === null ? null : (
          <>
            <div className="mocks-then">
              <select aria-label="Then switches" value={item.then.mode} disabled={!editable} onChange={(event) => { setThen({ mode: event.target.value as ThenDraft['mode'] }); }}>
                <option value="after">after this many responses in a row</option>
                <option value="when">after a request that matches</option>
              </select>
              {item.then.mode === 'after' ? (
                <input className="mocks-number" aria-label="Responses before switching" inputMode="numeric" value={item.then.after} readOnly={!editable} onChange={(event) => { setThen({ after: event.target.value }); }} />
              ) : null}
            </div>
            {item.then.mode === 'when' ? (
              <ConditionsTable rows={item.then.when} label="Then condition" editable={editable} onChange={(when) => { setThen({ when }); }} />
            ) : null}
            <p className="mocks-muted">It starts again when this route's scenario is picked or cleared, a test session restarts, or backend.json changes.</p>
          </>
        )}
      </div>

      <div className="mocks-request-col">
        <h3 className="mocks-label">Respond with</h3>
        <div className="mocks-fields">
          <label className="mocks-field">
            <span>Status</span>
            <input
              className="mocks-number"
              aria-label="Status"
              inputMode="numeric"
              value={item.body === 'normal' ? String(normalStatus(endpoint) ?? '') : item.status}
              placeholder={item.body === 'written' ? '200' : ''}
              readOnly={!editable}
              disabled={item.body === 'normal'}
              onChange={(event) => { set({ status: event.target.value }); }}
            />
          </label>
          <label className="mocks-field">
            <span>Delay</span>
            <span className="mocks-unit">
              <input className="mocks-number" aria-label="Delay in ms" inputMode="numeric" value={item.delay} placeholder={delayText(endpoint.latency) ?? 'none'} readOnly={!editable} onChange={(event) => { set({ delay: event.target.value }); }} />
              ms
            </span>
          </label>
          <label className="mocks-field">
            <span>Body</span>
            <select
              aria-label="Body"
              value={item.body}
              disabled={!editable}
              onChange={(event) => {
                const body = event.target.value as BodyKind;
                set({ body, ...(body === 'written' && bodyText.trim() === '' ? { bodyText: '{}' } : {}) });
              }}
            >
              {(['written', 'normal', 'none'] as const).map((kind) => <option key={kind} value={kind}>{labels[kind]}</option>)}
            </select>
          </label>
        </div>
        {item.body === 'written' ? (
          <div className="mocks-editor">
            <div className="mocks-editor-tool">
              <span className="mocks-muted">Placeholders such as {'{{params.id}}'} are filled in</span>
              <span className={bodyInvalid ? 'mocks-chip failed' : 'mocks-chip healthy'}>{bodyInvalid ? 'not valid JSON' : 'valid JSON'}</span>
            </div>
            <JsonEditor label="Response body" value={bodyText} onChange={(value) => { set({ bodyText: value }); }} height={160} invalid={bodyInvalid} readOnly={!editable} />
          </div>
        ) : item.body === 'normal' ? (
          <p className="mocks-muted">The normal response, {normalSource(endpoint)}, with its own status and headers. Only the delay changes.</p>
        ) : (
          <p className="mocks-muted">
            {Number.isInteger(status) && status >= 400 ? 'No body of its own: a 4xx or 5xx status sends the backend\'s error document.' : 'Just the status and headers, with an empty body.'}
          </p>
        )}
        {item.extra.schema === undefined ? null : (
          <details className="mocks-schema">
            <summary>Schema from the imported file</summary>
            <SchemaView schema={item.extra.schema} label={`Schema of ${item.name}`} />
          </details>
        )}
        {item.body === 'normal' ? null : (
          <>
            <h3 className="mocks-label">Headers</h3>
            <HeadersTable rows={item.headers} label="Response headers" editable={editable} onChange={(headers) => { set({ headers }); }} />
          </>
        )}
      </div>
    </div>
  );
}

/** The table settings and a preview with the current data, for a `crud` route's Normal. */
function CrudNormal({ backend, endpoint, collection, settings, editable, onChange }: {
  backend: string;
  endpoint: Extract<EndpointDef, { type: 'crud' }>;
  collection: CollectionDef | undefined;
  settings: CrudSettings;
  editable: boolean;
  onChange: (settings: CrudSettings) => void;
}) {
  const page = useAdminQuery<DataPage>(backend, `/data/${encodeURIComponent(endpoint.collection)}?limit=3`, { enabled: collection !== undefined });
  const owners = ownerFields(collection);
  const texts = textFields(collection);
  const lists = endpoint.action === 'list';
  const searched = settings.searchFields ?? texts;
  const preview = page.data === undefined ? undefined : crudPreview(endpoint, page.data.rows, page.data.total, settings.listShape);
  return (
    <div className="mocks-responses">
      {/* Closed by default, so the chips and the selected scenario come first (UX-8). */}
      <details className="mocks-request-col mocks-disclosure">
        <summary className="mocks-label">Table settings</summary>
        {collection === undefined ? <p className="mocks-muted">The {endpoint.collection} table does not exist.</p> : null}
        {lists ? (
          <label className="mocks-field">
            <span>List shape</span>
            <select aria-label="List shape" value={settings.listShape} disabled={!editable} onChange={(event) => { onChange({ ...settings, listShape: event.target.value as CrudSettings['listShape'] }); }}>
              <option value="dummyjson">{`{ ${endpoint.collection}, total, skip, limit }`}</option>
              <option value="paged">{'{ items, total, page, pageSize }'}</option>
            </select>
          </label>
        ) : null}
        <label className="mocks-field">
          <span>Owner field</span>
          <select aria-label="Owner field" value={settings.ownerField} disabled={!editable} onChange={(event) => { onChange({ ...settings, ownerField: event.target.value }); }}>
            <option value="">None: every row is shared</option>
            {owners.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <p className="mocks-muted">With an owner field, a signed-in user sees only their own rows, and a new row gets their id.</p>
        {lists ? (
          <fieldset className="mocks-search">
            <legend>Search fields</legend>
            <label>
              <Checkbox checked={settings.searchFields === null} disabled={!editable} onChange={(event) => { onChange({ ...settings, searchFields: event.target.checked ? null : [...texts] }); }} />
              Every text field
            </label>
            {texts.map((name) => (
              <label key={name}>
                <Checkbox
                  checked={searched.includes(name)}
                  disabled={!editable || settings.searchFields === null}
                  onChange={(event) => {
                    const next = event.target.checked ? [...searched, name] : searched.filter((field) => field !== name);
                    onChange({ ...settings, searchFields: texts.filter((field) => next.includes(field)) });
                  }}
                />
                {name}
              </label>
            ))}
            <p className="mocks-muted">The q query searches these.</p>
          </fieldset>
        ) : null}
      </details>
      <details className="mocks-request-col mocks-disclosure">
        <summary className="mocks-label">Preview with current data</summary>
        {page.isError ? <p className="mocks-error">{errorMessage(page.error)}</p> : null}
        {preview === undefined ? (
          page.isError ? null : <Skeleton label="Reading the rows" variant="table" />
        ) : (
          <pre className="logbox mocks-preview" aria-label="Preview with current data">{JSON.stringify(preview, null, 2)}</pre>
        )}
        {page.data === undefined || !lists ? null : (
          <p className="mocks-muted">
            The first {String(page.data.rows.length)} of {String(page.data.total)} rows, before the backend's success wrapper.
          </p>
        )}
      </details>
    </div>
  );
}

/** A fixed route's own status, body and headers. */
function FixedNormal({ fixed, endpoint, editable, onChange }: { fixed: FixedResponse; endpoint: EndpointDef; editable: boolean; onChange: (fixed: FixedResponse) => void }) {
  const status = fixed.status;
  let invalid = false;
  if (fixed.bodyText.trim() !== '') {
    try {
      JSON.parse(fixed.bodyText);
    } catch {
      invalid = true;
    }
  }
  return (
    <div className="mocks-responses">
      <div className="mocks-request-col">
        <h3 className="mocks-label">Respond with</h3>
        <div className="mocks-fields">
          <label className="mocks-field">
            <span>Status</span>
            <input className="mocks-number" aria-label="Normal status" inputMode="numeric" value={status} readOnly={!editable} onChange={(event) => { onChange({ ...fixed, status: event.target.value }); }} />
          </label>
          <span className="mocks-field">
            <span>Delay</span>
            <span className="mocks-muted">{delayText(endpoint.latency) ?? 'as the backend is set'}</span>
          </span>
        </div>
        <h3 className="mocks-label">Headers</h3>
        <HeadersTable rows={fixed.headers} label="Normal headers" editable={editable} onChange={(headers) => { onChange({ ...fixed, headers }); }} />
      </div>
      <div className="mocks-request-col">
        <h3 className="mocks-label">Body</h3>
        <div className="mocks-editor">
          <div className="mocks-editor-tool">
            <span className="mocks-muted">Written body</span>
            {fixed.bodyText.trim() === '' ? null : <span className={invalid ? 'mocks-chip failed' : 'mocks-chip healthy'}>{invalid ? 'not valid JSON' : 'valid JSON'}</span>}
          </div>
          <JsonEditor label="Normal body" value={fixed.bodyText} onChange={(value) => { onChange({ ...fixed, bodyText: value }); }} height={180} invalid={invalid} readOnly={!editable} />
        </div>
      </div>
    </div>
  );
}

/** Normal for the kinds whose response the engine or code builds. */
function OtherNormal({ endpoint }: { endpoint: EndpointDef }) {
  return (
    <div className="mocks-view">
      <h3 className="mocks-label">Respond with</h3>
      {endpoint.type === 'handler' ? (
        <p>
          Runs code: <span className="mocks-mono">{endpoint.file}</span>, stopped after {String(endpoint.timeoutMs ?? 5000)} ms.
        </p>
      ) : (
        <p>The engine builds this response.</p>
      )}
      <p className="mocks-muted">Delay: {delayText(endpoint.latency) ?? 'as the backend is set'}.</p>
    </div>
  );
}

export interface ResponsesTabProps {
  backend: string;
  endpoint: EndpointDef;
  collections: readonly CollectionDef[];
  scenarios: Scenarios | undefined;
  canWrite: boolean;
  onSaved: () => Promise<void>;
}

/**
 * The Responses tab of a route (E3): whether the app gets the matching scenario or always one, the scenario chips in
 * their order (⌥↑ and ⌥↓ or dragging move them), and the selected scenario or the normal response. Changes stay a draft
 * until Save writes them to backend.json through `PUT /endpoints/:id`. Picking a scenario uses `/scenarios/:id` at once.
 */
export function ResponsesTab({ backend, endpoint, collections, scenarios, canWrite, onSaved }: ResponsesTabProps) {
  const api = useApi();
  const { addToast } = useToast();
  const groupName = useId();
  const saved = useMemo(() => draftOf(endpoint), [endpoint]);
  const [edits, setEdits] = useState<ResponsesDraft | null>(null);
  const [selected, setSelected] = useState(NORMAL);
  const [menu, setMenu] = useState<{ position: MenuPosition; trigger: HTMLElement } | null>(null);
  const [chipMenu, setChipMenu] = useState<{ key: string; items: MenuItem[]; position: MenuPosition; trigger: HTMLElement } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const chips = useRef<HTMLDivElement>(null);
  const focusChip = useRef<string | null>(null);
  const dragging = useRef<string | null>(null);
  const draft = edits ?? saved;
  const route = `${endpoint.method} ${endpoint.path}`;
  const id = encodeURIComponent(endpoint.id);
  const dirty = edits !== null && canonical(edits) !== canonical(saved);
  const problems = responseProblems(draft, endpoint);
  const names = draft.items.map((item) => item.name);
  const savedNames = Object.keys(endpoint.scenarios ?? {});
  const live = scenarios?.active[endpoint.id];
  const always = live !== undefined;
  const current = draft.items.find((item) => item.key === selected);
  const shown = current === undefined ? NORMAL : selected;
  const collection = endpoint.type === 'crud' ? collections.find((item) => item.name === endpoint.collection) : undefined;
  const savedName = (key: string): string | null => (key.startsWith('saved:') && savedNames.includes(key.slice(6)) ? key.slice(6) : null);

  useEffect(() => {
    if (focusChip.current === null) return;
    chips.current?.querySelector<HTMLElement>(`[data-chip="${CSS.escape(focusChip.current)}"]`)?.focus();
    focusChip.current = null;
  });

  const update = (change: (draft: ResponsesDraft) => ResponsesDraft) => {
    setEdits((existing) => change(existing ?? saved));
  };
  const setItems = (change: (items: ScenarioItem[]) => ScenarioItem[]) => {
    update((value) => ({ ...value, items: change(value.items) }));
  };

  const pick = useMutation({
    mutationFn: (name: string | null) => (name === null ? adminSend(api, backend, 'DELETE', `/scenarios/${id}`) : adminSend(api, backend, 'PUT', `/scenarios/${id}`, { name })),
    onSettled: onSaved,
  });
  /** The rotation mode saves on its own, like Make live: it is a route setting, not part of a scenario's draft (M20). */
  const rotate = useMutation({
    mutationFn: (mode: Rotation) => {
      // Matching is the default, so it leaves the key out.
      const next: Record<string, unknown> = { ...endpoint };
      if (mode === 'matching') delete next.rotation;
      else next.rotation = mode;
      return adminSend(api, backend, 'PUT', `/endpoints/${id}`, next);
    },
    onSettled: onSaved,
  });
  const resetRotation = useMutation({
    mutationFn: () => adminSend(api, backend, 'POST', `/endpoints/${id}/rotation/reset`),
    onSuccess: () => {
      addToast({ message: `Rotation of ${route} starts again from the first scenario.` });
    },
  });
  const save = useMutation({
    mutationFn: (value: ResponsesDraft) => adminSend(api, backend, 'PUT', `/endpoints/${id}`, withResponses(endpoint, value)),
    onSuccess: async (_reply, value) => {
      await onSaved();
      const chosen = value.items.find((item) => item.key === selected);
      setEdits(null);
      setSelected(chosen === undefined ? NORMAL : savedKey(chosen.name.trim()));
      addToast({ message: `Saved the responses of ${route}.` });
    },
  });

  const select = (key: string, focus = false) => {
    setSelected(key);
    if (focus) focusChip.current = key;
  };
  const move = (key: string, by: number) => {
    const index = draft.items.findIndex((item) => item.key === key);
    const item = draft.items[index];
    if (item === undefined) return;
    const target = Math.max(0, Math.min(draft.items.length - 1, index + by));
    if (target === index) return;
    setItems((items) => moveItem(items, index, by));
    focusChip.current = key;
    setAnnouncement(`${item.name} moved to place ${String(target + 1)} of ${String(draft.items.length)}.`);
  };
  const remove = (item: ScenarioItem, focus = false) => {
    const index = draft.items.findIndex((entry) => entry.key === item.key);
    const neighbour = draft.items[index + 1] ?? draft.items[index - 1];
    setItems((items) => items.filter((entry) => entry.key !== item.key));
    select(neighbour?.key ?? NORMAL, focus);
    addToast({
      message: `Removed the scenario ${item.name}. Save to keep the change.`,
      duration: 8000,
      undo: {
        label: 'Undo',
        onClick: () => {
          setEdits((existing) => {
            const base = existing ?? saved;
            const items = [...base.items];
            items.splice(Math.min(index, items.length), 0, item);
            return { ...base, items };
          });
          setSelected(item.key);
        },
      },
    });
  };
  const add = (preset: Preset) => {
    const item = preset.make(names);
    setItems((items) => [...items, item]);
    select(item.key);
  };

  const chipKey = (event: KeyboardEvent<HTMLDivElement>, key: string) => {
    const order = [NORMAL, ...draft.items.map((item) => item.key)];
    const index = order.indexOf(key);
    const go = (target: string | undefined) => {
      if (target === undefined) return;
      event.preventDefault();
      select(target, true);
    };
    const earlier = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
    const later = event.key === 'ArrowDown' || event.key === 'ArrowRight';
    if (event.altKey && (earlier || later)) {
      event.preventDefault();
      if (canWrite && key !== NORMAL) move(key, earlier ? -1 : 1);
      return;
    }
    if (earlier) go(order[index - 1]);
    else if (later) go(order[index + 1]);
    else if (event.key === 'Home') go(order[0]);
    else if (event.key === 'End') go(order.at(-1));
    else if ((event.key === 'Delete' || event.key === 'Backspace') && canWrite && key !== NORMAL) {
      const item = draft.items.find((entry) => entry.key === key);
      if (item !== undefined) {
        event.preventDefault();
        remove(item, true);
      }
    }
  };
  const drop = (event: DragEvent<HTMLDivElement>, key: string) => {
    event.preventDefault();
    const from = draft.items.findIndex((item) => item.key === dragging.current);
    const to = key === NORMAL ? 0 : draft.items.findIndex((item) => item.key === key);
    dragging.current = null;
    if (from < 0 || to < 0 || from === to) return;
    const item = draft.items[from];
    setItems((items) => moveItem(items, from, to - from));
    if (item !== undefined) setAnnouncement(`${item.name} moved to place ${String(to + 1)} of ${String(draft.items.length)}.`);
  };

  const presets = presetsFor(endpoint, draft.crud?.listShape);
  const menuItems: MenuItem[] = presets.flatMap((preset) => [
    ...(preset.id === 'blank' ? [{ id: 'sep', separator: true as const }] : []),
    { id: preset.id, label: preset.label, onSelect: () => { add(preset); } },
  ]);

  const normalDetail = chipDetail(normalStatus(endpoint), delayText(endpoint.latency));
  const chip = (key: string, name: string, detail: string, tone: string, mark: string | null, index: number | null) => {
    const on = key === shown;
    const movable = canWrite && index !== null;
    return (
      <div
        key={key}
        role="option"
        aria-selected={on}
        tabIndex={on ? 0 : -1}
        data-chip={key}
        className="mocks-tile"
        aria-label={`${name}${detail === '' ? '' : `, ${detail}`}${mark === null ? '' : `, ${mark}`}`}
        draggable={movable}
        onClick={(event) => {
          event.currentTarget.focus();
          select(key);
        }}
        onKeyDown={(event) => {
          if (canWrite && key !== NORMAL && ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu')) {
            event.preventDefault();
            setChipMenu({ key, items: chipMenuItems(key), position: menuPosition(event.currentTarget), trigger: event.currentTarget });
            return;
          }
          chipKey(event, key);
        }}
        {...(canWrite && key !== NORMAL
          ? {
              onContextMenu: (event: MouseEvent<HTMLDivElement>) => {
                event.preventDefault();
                select(key);
                setChipMenu({ key, items: chipMenuItems(key), position: { x: event.clientX, y: event.clientY }, trigger: event.currentTarget });
              },
            }
          : {})}
        {...(movable ? { onDragStart: (event: DragEvent<HTMLDivElement>) => { dragging.current = key; event.dataTransfer.effectAllowed = 'move'; } } : {})}
        {...(canWrite ? { onDragOver: (event: DragEvent<HTMLDivElement>) => { if (dragging.current !== null) event.preventDefault(); }, onDrop: (event: DragEvent<HTMLDivElement>) => { drop(event, key); } } : {})}
      >
        {movable ? <span className="mocks-grip" aria-hidden="true">⋮⋮</span> : null}
        <span className={`mocks-dot ${tone}`} aria-hidden="true" />
        <b aria-hidden="true">{name}</b>
        {detail === '' ? null : <span className="mocks-mono" aria-hidden="true">{detail}</span>}
        {mark === null ? null : <span className="mocks-mark" aria-hidden="true">{mark}</span>}
      </div>
    );
  };
  /** The chip's menu: Make live or Stop pinning (UX-9). */
  const chipMenuItems = (key: string): MenuItem[] => {
    const name = savedName(key);
    const isLive = name !== null && name === live;
    const item = draft.items.find((entry) => entry.key === key);
    return [
      isLive
        ? { id: 'unpin', label: 'Stop pinning', onSelect: () => { pick.mutate(null); } }
        : {
            id: 'live',
            label: 'Make live',
            ...(name === null ? { disabledReason: 'Save the scenario first' } : {}),
            onSelect: () => { if (name !== null) pick.mutate(name); },
          },
      { id: 'sep', separator: true },
      // Delete lives here and on Del, with Undo, not beside the Name input (UX-8).
      { id: 'delete', label: 'Delete', danger: true, onSelect: () => { if (item !== undefined) remove(item, true); } },
    ];
  };
  const toneOf = (status: number | null): string => (status === null ? 'ok' : statusTone(status));
  const faults = faultsSummary(endpoint.faults);
  const liveIsOwn = live !== undefined && draft.items.some((item) => item.key === savedKey(live));

  return (
    <div className="mocks-view">
      <div className="mocks-row-line mocks-gets">
        {/* The mode as a sentence; pinning is one explicit action, Make live, never a chip click (UX-9). */}
        <p className="mocks-gets-line" role="status" aria-label="Your app gets" id={`${groupName}-label`}>
          <span className="mocks-label">Your app gets:</span>{' '}
          <strong>{always ? `${live} (pinned)` : 'the first matching scenario'}</strong>
        </p>
        {canWrite && always ? (
          <button type="button" className="ghost" disabled={pick.isPending} onClick={() => { pick.mutate(null); }}>
            Stop pinning
          </button>
        ) : null}
        {canWrite ? (
          <button
            type="button"
            className="mocks-add-scenario"
            aria-haspopup="menu"
            aria-expanded={menu !== null}
            onClick={(event) => { setMenu({ position: menuPosition(event.currentTarget), trigger: event.currentTarget }); }}
          >
            + Add scenario
          </button>
        ) : null}
      </div>
      {/* The mode explanation is one sentence or help behind ?, not a paragraph above the chips (UX-8). */}
      <p className="mocks-muted mocks-gets-note">
        {always
          ? liveIsOwn
            ? `Every request gets ${live}, whatever it sends.`
            : Object.hasOwn(BUILTIN_SCENARIOS, live)
              ? `Every request gets the built-in ${live}.`
              : `The pinned scenario ${live} no longer exists, so the matching scenario responds.`
          : 'The first scenario that matches responds, else Normal.'}{' '}
        <HelpIcon text={`The order decides which scenario matches first: drag a scenario or press ⌥↑ and ⌥↓.${savedNames.length === 0 ? ' Save a scenario to pin it with Make live.' : ''}`} />
      </p>
      <div className="mocks-row-line mocks-rotation">
        <RadioGroup
          name={`${groupName}-rotation`}
          label="Rotation"
          variant="segmented"
          value={endpoint.rotation ?? 'matching'}
          disabled={!canWrite || rotate.isPending}
          onChange={(mode) => { rotate.mutate(mode); }}
          options={ROTATION_MODES.map((mode) => ({ value: mode.id, label: mode.name }))}
        />
        {canWrite && (endpoint.rotation ?? 'matching') !== 'matching' ? (
          <button type="button" className="ghost" disabled={resetRotation.isPending} onClick={() => { resetRotation.mutate(); }}>
            Reset rotation
          </button>
        ) : null}
        <span className="mocks-muted">
          {ROTATION_MODES.find((mode) => mode.id === (endpoint.rotation ?? 'matching'))?.about}
          {(endpoint.rotation ?? 'matching') !== 'matching' && savedNames.length === 0 ? ' Save a scenario to rotate through.' : ''}
        </span>
      </div>
      {rotate.error === null && resetRotation.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(rotate.error ?? resetRotation.error)}</p>}
      {faults === null ? null : <p className="mocks-muted" aria-label="Endpoint faults">{faults}</p>}
      {pick.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(pick.error)}</p>}

      <div className="mocks-chips" role="listbox" aria-label="Scenarios" aria-orientation="horizontal" ref={chips}>
        {chip(NORMAL, 'Normal', normalDetail, toneOf(normalStatus(endpoint)), always ? null : 'Default', null)}
        {draft.items.map((item, index) => {
          const status = itemStatus(item, endpoint);
          const delay = item.delay.trim() === '' ? delayText(endpoint.latency) : `${item.delay.trim()} ms`;
          return chip(item.key, item.name.trim() === '' ? 'Unnamed' : item.name, chipDetail(status, delay), toneOf(status), live !== undefined && item.key === savedKey(live) ? 'Live' : null, index);
        })}
      </div>
      <p className="signal-sr-only" role="status" aria-live="polite">{announcement}</p>

      {current === undefined ? (
        endpoint.type === 'crud' && draft.crud !== null ? (
          <CrudNormal backend={backend} endpoint={endpoint} collection={collection} settings={draft.crud} editable={canWrite} onChange={(crud) => { update((value) => ({ ...value, crud })); }} />
        ) : endpoint.type === 'static' && draft.fixed !== null ? (
          <FixedNormal fixed={draft.fixed} endpoint={endpoint} editable={canWrite} onChange={(fixed) => { update((value) => ({ ...value, fixed })); }} />
        ) : (
          <OtherNormal endpoint={endpoint} />
        )
      ) : (
        <ScenarioPanel
          key={current.key}
          item={current}
          endpoint={endpoint}
          names={names}
          editable={canWrite}
          onChange={(item) => { setItems((items) => items.map((entry) => (entry.key === item.key ? item : entry))); }}
          onRename={(name) => { setItems((items) => renameItem(items, current.key, name)); }}
          {...(canWrite && savedName(current.key) !== null && savedName(current.key) !== live
            ? { onMakeLive: () => { const name = savedName(current.key); if (name !== null) pick.mutate(name); } }
            : {})}
          {...(canWrite && live !== undefined && savedName(current.key) === live ? { onStopPinning: () => { pick.mutate(null); } } : {})}
          {...(canWrite
            ? { onMenu: (trigger: HTMLElement) => { setChipMenu({ key: current.key, items: chipMenuItems(current.key), position: menuPosition(trigger), trigger }); } }
            : {})}
        />
      )}

      {canWrite && (dirty || save.isPending) ? (
        <div className="mocks-save" role="group" aria-label="Unsaved response changes">
          {problems.length === 0 ? null : (
            <ul className="mocks-error mocks-problems" role="alert">
              {problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          )}
          {save.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(save.error)}</p>}
          <span className="mocks-muted">Unsaved changes</span>
          <button type="button" disabled={save.isPending} onClick={() => { setEdits(null); save.reset(); }}>
            Discard
          </button>
          <button type="button" className="primary" disabled={save.isPending || problems.length > 0} onClick={() => { save.mutate(draft); }}>
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : null}

      <ContextMenu
        label={chipMenu === null ? 'Scenario actions' : `Actions for ${savedName(chipMenu.key) ?? 'scenario'}`}
        items={chipMenu?.items ?? []}
        position={chipMenu?.position ?? null}
        returnFocus={chipMenu?.trigger}
        onClose={() => { setChipMenu(null); }}
      />
      <ContextMenu
        label="Add scenario"
        items={menu === null ? [] : menuItems}
        position={menu?.position ?? null}
        returnFocus={menu?.trigger}
        onClose={() => { setMenu(null); }}
      />
    </div>
  );
}
