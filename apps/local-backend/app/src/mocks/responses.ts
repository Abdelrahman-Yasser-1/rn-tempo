import type { CollectionDef, EndpointDef, LatencyDef, Scenario, ScenarioCondition, ScenarioThen } from '../api/types';
import type { KeyValueRow } from '../components/KeyValueTable';

/** The engine's limits (`engine/src/schema.ts` ScenarioSchema and `engine/src/constants.ts` MAX_DELAY_MS). */
export const SCENARIO_LIMITS = { delayMs: 60_000, run: 10_000, conditions: 20, value: 2000, conditionName: 200, name: 100 } as const;

export const CONDITION_PARTS = ['query', 'header', 'body', 'param'] as const;
export const CONDITION_TESTS = ['equals', 'contains', 'present', 'missing', 'matches'] as const;

/** The engine's built-in scenarios (`engine/src/shared/scenarios.ts`). Every endpoint has them; an own scenario of the same name wins. */
export const BUILTIN_SCENARIOS: Readonly<Record<string, Scenario>> = {
  notFound: { status: 404 },
  unauthorized: { status: 401 },
  forbidden: { status: 403 },
  rateLimited: { status: 429 },
  serverError: { status: 500 },
  unavailable: { status: 503 },
  slow: { delayMs: 3000 },
};

/**
 * Where a scenario's body comes from. `written`: its own JSON body. `normal`: the route's normal response (from the table,
 * from code or as set), only delayed. `none`: just the status, which for 4xx and 5xx is the backend's error document.
 */
export type BodyKind = 'written' | 'normal' | 'none';

export interface ConditionRow {
  key: string;
  part: ScenarioCondition['part'];
  name: string;
  test: ScenarioCondition['test'];
  value: string;
}

export interface ThenDraft {
  /** The scenario that responds next, or '' for the normal response. */
  scenario: string;
  mode: 'after' | 'when';
  after: string;
  when: ConditionRow[];
}

/** One scenario as the Responses tab edits it. `key` keeps it apart while its name changes. */
export interface ScenarioItem {
  key: string;
  name: string;
  status: string;
  delay: string;
  body: BodyKind;
  bodyText: string;
  headers: KeyValueRow[];
  when: ConditionRow[];
  then: ThenDraft | null;
  /** The keys this tab does not edit (`description` and `schema` from an imported file), kept as they are. */
  extra: Pick<Scenario, 'description' | 'schema'>;
}

/** A `crud` route's table settings. `searchFields: null` searches every text field. */
export interface CrudSettings {
  listShape: 'dummyjson' | 'paged';
  ownerField: string;
  searchFields: string[] | null;
}

/** A fixed route's own response. */
export interface FixedResponse {
  status: string;
  bodyText: string;
  headers: KeyValueRow[];
}

export interface ResponsesDraft {
  items: ScenarioItem[];
  crud: CrudSettings | null;
  fixed: FixedResponse | null;
}

let counter = 0;
/** A key for a new row or scenario, unique for the session. */
export const newKey = (prefix: string): string => {
  counter += 1;
  return `${prefix}${String(counter)}`;
};

/** The key of a saved scenario in a fresh draft. */
export const savedKey = (name: string): string => `saved:${name}`;

export const needsValue = (test: ScenarioCondition['test']): boolean => test === 'equals' || test === 'contains' || test === 'matches';

const pretty = (value: unknown): string => JSON.stringify(value, null, 2);

const headerRows = (headers: Record<string, string> | undefined, prefix: string): KeyValueRow[] =>
  Object.entries(headers ?? {}).map(([key, value], index) => ({ id: `${prefix}:h${String(index)}`, enabled: true, key, value, description: '' }));

const conditionRows = (conditions: readonly ScenarioCondition[] | undefined, prefix: string): ConditionRow[] =>
  (conditions ?? []).map((condition, index) => ({ key: `${prefix}:c${String(index)}`, part: condition.part, name: condition.name, test: condition.test, value: condition.value ?? '' }));

export const emptyCondition = (): ConditionRow => ({ key: newKey('c'), part: 'header', name: '', test: 'equals', value: '' });
export const emptyHeader = (): KeyValueRow => ({ id: newKey('h'), enabled: true, key: '', value: '', description: '' });

export function bodyKindOf(scenario: Scenario): BodyKind {
  if (scenario.body !== undefined) return 'written';
  return scenario.status === undefined ? 'normal' : 'none';
}

/** A saved scenario as an editable item. */
export function itemOf(key: string, name: string, scenario: Scenario): ScenarioItem {
  const then = scenario.then;
  return {
    key,
    name,
    status: scenario.status === undefined ? '' : String(scenario.status),
    delay: scenario.delayMs === undefined ? '' : String(scenario.delayMs),
    body: bodyKindOf(scenario),
    bodyText: scenario.body === undefined ? '' : pretty(scenario.body),
    headers: headerRows(scenario.headers, key),
    when: conditionRows(scenario.when, key),
    then:
      then === undefined
        ? null
        : { scenario: then.scenario ?? '', mode: then.when === undefined ? 'after' : 'when', after: then.after === undefined ? '1' : String(then.after), when: conditionRows(then.when, `${key}:then`) },
    extra: { ...(scenario.description === undefined ? {} : { description: scenario.description }), ...(scenario.schema === undefined ? {} : { schema: scenario.schema }) },
  };
}

/** The draft of a route as saved: its scenarios in order, and its table settings or fixed response. */
export function draftOf(endpoint: EndpointDef): ResponsesDraft {
  return {
    items: Object.entries(endpoint.scenarios ?? {}).map(([name, scenario]) => itemOf(savedKey(name), name, scenario)),
    crud:
      endpoint.type === 'crud'
        ? { listShape: endpoint.listShape ?? 'dummyjson', ownerField: endpoint.ownerField ?? '', searchFields: endpoint.searchFields === undefined ? null : [...endpoint.searchFields] }
        : null,
    fixed:
      endpoint.type === 'static'
        ? { status: String(endpoint.status ?? 200), bodyText: endpoint.body === undefined ? '' : pretty(endpoint.body), headers: headerRows(endpoint.headers, 'normal') }
        : null,
  };
}

const conditionsKey = (rows: readonly ConditionRow[]) => rows.map((row) => [row.part, row.name, row.test, needsValue(row.test) ? row.value : '']);
const headersKey = (rows: readonly KeyValueRow[]) => rows.map((row) => [row.key, row.value]);

/** The draft without its editing keys, to tell whether anything changed. */
export function canonical(draft: ResponsesDraft): string {
  return JSON.stringify({
    items: draft.items.map((item) => ({
      name: item.name,
      status: item.body === 'normal' ? '' : item.status,
      delay: item.delay,
      body: item.body,
      bodyText: item.body === 'written' ? item.bodyText : '',
      headers: headersKey(item.headers),
      when: conditionsKey(item.when),
      then: item.then === null ? null : { scenario: item.then.scenario, mode: item.then.mode, value: item.then.mode === 'after' ? item.then.after : conditionsKey(item.then.when) },
    })),
    crud: draft.crud,
    fixed: draft.fixed === null ? null : { status: draft.fixed.status, bodyText: draft.fixed.bodyText, headers: headersKey(draft.fixed.headers) },
  });
}

const conditionOf = (row: ConditionRow): ScenarioCondition => ({ part: row.part, name: row.name.trim(), test: row.test, ...(needsValue(row.test) ? { value: row.value } : {}) });

const headerRecord = (rows: readonly KeyValueRow[]): Record<string, string> =>
  Object.fromEntries(rows.filter((row) => row.key.trim() !== '').map((row) => [row.key.trim(), row.value]));

const parse = (text: string): unknown => JSON.parse(text) as unknown;

/** A scenario as `backend.json` keeps it. Call only when `responseProblems` found nothing. */
export function scenarioOf(item: ScenarioItem): Scenario {
  const scenario: Scenario = { ...item.extra };
  if (item.when.length > 0) scenario.when = item.when.map(conditionOf);
  if (item.body !== 'normal' && item.status.trim() !== '') scenario.status = Number(item.status);
  if (item.delay.trim() !== '') scenario.delayMs = Number(item.delay);
  if (item.body === 'written') scenario.body = parse(item.bodyText);
  const headers = headerRecord(item.headers);
  if (Object.keys(headers).length > 0) scenario.headers = headers;
  if (item.then !== null) {
    const then: ScenarioThen = item.then.scenario === '' ? {} : { scenario: item.then.scenario };
    if (item.then.mode === 'after') then.after = Number(item.then.after);
    else then.when = item.then.when.map(conditionOf);
    scenario.then = then;
  }
  return scenario;
}

/**
 * The endpoint with the draft applied, for `PUT /endpoints/:id`: scenarios in the draft's order (the order decides which
 * `when` match wins), and the table settings or the fixed response. Every other key is kept as it was.
 */
export function withResponses(endpoint: EndpointDef, draft: ResponsesDraft): EndpointDef {
  const next: EndpointDef = { ...endpoint };
  const scenarios = Object.fromEntries(draft.items.map((item) => [item.name.trim(), scenarioOf(item)]));
  if (draft.items.length === 0 && endpoint.scenarios === undefined) delete next.scenarios;
  else next.scenarios = scenarios;
  if (next.type === 'crud' && draft.crud !== null) {
    if (endpoint.type === 'crud' && endpoint.listShape === undefined && draft.crud.listShape === 'dummyjson') delete next.listShape;
    else next.listShape = draft.crud.listShape;
    if (draft.crud.ownerField === '') delete next.ownerField;
    else next.ownerField = draft.crud.ownerField;
    if (draft.crud.searchFields === null) delete next.searchFields;
    else next.searchFields = [...draft.crud.searchFields];
  }
  if (next.type === 'static' && draft.fixed !== null) {
    next.status = Number(draft.fixed.status);
    if (draft.fixed.bodyText.trim() === '') delete next.body;
    else next.body = parse(draft.fixed.bodyText);
    const headers = headerRecord(draft.fixed.headers);
    if (Object.keys(headers).length === 0) delete next.headers;
    else next.headers = headers;
  }
  return next;
}

const isWhole = (text: string, min: number, max: number): boolean => /^\d{1,9}$/.test(text.trim()) && Number(text) >= min && Number(text) <= max;
const isJson = (text: string): boolean => {
  try {
    parse(text);
    return true;
  } catch {
    return false;
  }
};
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

function headerProblem(rows: readonly KeyValueRow[]): string | null {
  const seen = new Set<string>();
  for (const row of rows) {
    const name = row.key.trim();
    if (name === '') {
      if (row.value !== '') return 'every header with a value needs a name';
      continue;
    }
    if (!HEADER_NAME.test(name)) return `"${name}" is not a header name`;
    if (seen.has(name.toLowerCase())) return `the header "${name}" is listed twice`;
    seen.add(name.toLowerCase());
  }
  return null;
}

function conditionProblem(rows: readonly ConditionRow[]): string | null {
  if (rows.length > SCENARIO_LIMITS.conditions) return `at most ${String(SCENARIO_LIMITS.conditions)} conditions`;
  for (const row of rows) {
    const name = row.name.trim();
    if (name === '') return 'every condition needs a name';
    if (name.length > SCENARIO_LIMITS.conditionName) return `a condition name has at most ${String(SCENARIO_LIMITS.conditionName)} characters`;
    if (row.part === 'body' && !name.startsWith('$')) return `"${name}" is not a JSON path; use a path like $.user.id`;
    if (needsValue(row.test) && row.value === '') return `the "${row.test}" test on ${name} needs a value`;
    if (row.value.length > SCENARIO_LIMITS.value) return `a condition value has at most ${String(SCENARIO_LIMITS.value)} characters`;
    if (row.test === 'matches') {
      try {
        new RegExp(row.value, 'u');
      } catch {
        return `"${row.value}" is not a valid pattern`;
      }
    }
  }
  return null;
}

/** What is wrong with one scenario, if anything, as a phrase. `names` are every scenario name in the draft. */
export function itemProblem(item: ScenarioItem, names: readonly string[]): string | null {
  const name = item.name.trim();
  if (name === '') return 'a scenario needs a name';
  if (name.length > SCENARIO_LIMITS.name) return `a name has at most ${String(SCENARIO_LIMITS.name)} characters`;
  if (/^\d+$/.test(name)) return 'a name of digits alone cannot keep its place in the order; add a letter';
  if (names.filter((other) => other.trim() === name).length > 1) return `two scenarios are named "${name}"`;
  if (item.body === 'none' && !isWhole(item.status, 100, 599)) return 'a response without a body needs a status from 100 to 599';
  if (item.body === 'written' && item.status.trim() !== '' && !isWhole(item.status, 100, 599)) return 'the status is a number from 100 to 599';
  if (item.delay.trim() !== '' && !isWhole(item.delay, 0, SCENARIO_LIMITS.delayMs)) return `the delay is a number of milliseconds up to ${SCENARIO_LIMITS.delayMs.toLocaleString('en-US')}`;
  if (item.body === 'written' && !isJson(item.bodyText)) return 'the body is not valid JSON';
  const headers = headerProblem(item.headers);
  if (headers !== null) return headers;
  const when = conditionProblem(item.when);
  if (when !== null) return when;
  if (item.then !== null) {
    const target = item.then.scenario;
    if (target !== '' && !names.some((other) => other.trim() === target) && !Object.hasOwn(BUILTIN_SCENARIOS, target)) return `"Then" names "${target}", which is not a scenario`;
    if (item.then.mode === 'after' && !isWhole(item.then.after, 1, SCENARIO_LIMITS.run)) return `"Then" counts from 1 to ${SCENARIO_LIMITS.run.toLocaleString('en-US')} responses`;
    if (item.then.mode === 'when') {
      if (item.then.when.length === 0) return '"Then" needs at least one condition';
      const problem = conditionProblem(item.then.when);
      if (problem !== null) return `"Then": ${problem}`;
    }
  }
  return null;
}

/** Every problem of the draft as a sentence, in order. Save waits until there are none. */
export function responseProblems(draft: ResponsesDraft, endpoint: EndpointDef): string[] {
  const names = draft.items.map((item) => item.name);
  const problems: string[] = [];
  for (const item of draft.items) {
    const problem = itemProblem(item, names);
    if (problem !== null) problems.push(`${item.name.trim() === '' ? 'A scenario' : item.name.trim()}: ${problem}.`);
  }
  if (draft.crud !== null && draft.crud.ownerField !== '' && endpoint.auth !== 'bearer') {
    problems.push('Normal: an owner field needs sign-in; turn on Needs sign-in in Request first.');
  }
  if (draft.fixed !== null) {
    if (!isWhole(draft.fixed.status, 100, 599)) problems.push('Normal: the status is a number from 100 to 599.');
    if (draft.fixed.bodyText.trim() !== '' && !isJson(draft.fixed.bodyText)) problems.push('Normal: the body is not valid JSON.');
    const headers = headerProblem(draft.fixed.headers);
    if (headers !== null) problems.push(`Normal: ${headers}.`);
  }
  return problems;
}

/** The status the route sends as usual, where it is known. */
export function normalStatus(endpoint: EndpointDef): number | null {
  if (endpoint.type === 'static') return endpoint.status ?? 200;
  if (endpoint.type === 'crud') return endpoint.successStatus ?? (endpoint.action === 'create' ? 201 : 200);
  return null;
}

/** The route's own delay as a short phrase, or null when it inherits the backend's. */
export function delayText(latency: LatencyDef | 'inherit' | undefined): string | null {
  if (latency === undefined || latency === 'inherit') return null;
  return 'fixedMs' in latency ? `${String(latency.fixedMs)} ms` : `${String(latency.minMs)}–${String(latency.maxMs)} ms`;
}

/** The status a scenario sends, where it is known: its own, or the normal one when it keeps the normal response. */
export function itemStatus(item: ScenarioItem, endpoint: EndpointDef): number | null {
  if (item.body !== 'normal' && isWhole(item.status, 100, 599)) return Number(item.status);
  if (item.body === 'written') return 200;
  return normalStatus(endpoint);
}

/** What a chip says under its name: the status and the delay. */
export function chipDetail(status: number | null, delay: string | null): string {
  return [status === null ? null : String(status), delay].filter((part) => part !== null).join(' · ');
}

/** A name not yet taken: `base`, then `base2`, `base3`… */
export function uniqueName(base: string, names: readonly string[]): string {
  const taken = new Set(names.map((name) => name.trim()));
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base}${String(index)}`)) index += 1;
  return `${base}${String(index)}`;
}

export interface Preset {
  id: string;
  label: string;
  make: (names: readonly string[]) => ScenarioItem;
}

const blankItem = (name: string): ScenarioItem => ({
  key: newKey('new'),
  name,
  status: '',
  delay: '',
  body: 'none',
  bodyText: '',
  headers: [],
  when: [],
  then: null,
  extra: {},
});

const PRESET_LABELS: Record<string, string> = {
  notFound: 'Not found',
  serverError: 'Server error',
  unauthorized: 'Unauthorized',
  forbidden: 'Forbidden',
  rateLimited: 'Rate limited',
  unavailable: 'Unavailable',
  slow: 'Slow',
};
const PRESET_ORDER = ['notFound', 'serverError', 'unauthorized', 'forbidden', 'rateLimited', 'unavailable'] as const;

/** The body of an empty list for this route: shaped like its list response for a collection, `[]` otherwise. */
function emptyListBody(endpoint: EndpointDef, listShape: CrudSettings['listShape']): unknown {
  if (endpoint.type !== 'crud') return [];
  return listShape === 'paged' ? { items: [], total: 0, page: 1, pageSize: endpoint.defaultLimit ?? 30 } : { [endpoint.collection]: [], total: 0, skip: 0, limit: 0 };
}

/**
 * The presets Add scenario offers: the engine's built-ins (a status without a body sends the backend's error document;
 * Slow keeps the normal response), Empty list for routes that list things, then a blank scenario.
 */
export function presetsFor(endpoint: EndpointDef, listShape: CrudSettings['listShape'] = 'dummyjson'): Preset[] {
  const statusPresets: Preset[] = PRESET_ORDER.map((id) => {
    const status = BUILTIN_SCENARIOS[id]?.status ?? 500;
    return { id, label: `${PRESET_LABELS[id] ?? id} · ${String(status)}`, make: (names) => ({ ...blankItem(uniqueName(id, names)), status: String(status) }) };
  });
  const lists = (endpoint.type === 'crud' && endpoint.action === 'list') || (endpoint.type === 'static' && endpoint.method === 'GET');
  const empty: Preset[] = lists
    ? [{ id: 'emptyList', label: 'Empty list · 200', make: (names) => ({ ...blankItem(uniqueName('emptyList', names)), status: '200', body: 'written', bodyText: pretty(emptyListBody(endpoint, listShape)) }) }]
    : [];
  const slow = BUILTIN_SCENARIOS.slow?.delayMs ?? 3000;
  return [
    ...statusPresets,
    ...empty,
    { id: 'slow', label: `Slow · ${String(slow)} ms`, make: (names) => ({ ...blankItem(uniqueName('slow', names)), body: 'normal', delay: String(slow) }) },
    { id: 'blank', label: 'Blank scenario', make: (names) => ({ ...blankItem(uniqueName('scenario', names)), status: '200', body: 'written', bodyText: '{}' }) },
  ];
}

/** Moves one item by `by` places, staying inside the list. */
export function moveItem<T>(items: readonly T[], index: number, by: number): T[] {
  const target = Math.max(0, Math.min(items.length - 1, index + by));
  if (target === index || index < 0 || index >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(index, 1);
  if (moved !== undefined) next.splice(target, 0, moved);
  return next;
}

/** Renames a scenario, and every "Then" that pointed to its old name. */
export function renameItem(items: readonly ScenarioItem[], key: string, name: string): ScenarioItem[] {
  const old = items.find((item) => item.key === key)?.name;
  return items.map((item) => {
    const renamed = item.key === key ? { ...item, name } : item;
    return old !== undefined && renamed.then !== null && renamed.then.scenario === old && old !== '' ? { ...renamed, then: { ...renamed.then, scenario: name } } : renamed;
  });
}

/** The fields of a collection that can hold the owner's id: numbers and relations. */
export const ownerFields = (collection: CollectionDef | undefined): string[] =>
  (collection?.fields ?? []).filter((field) => field.type === 'number' || field.type === 'relation').map((field) => field.name);

/** The fields `q` can search: strings and enums. */
export const textFields = (collection: CollectionDef | undefined): string[] =>
  (collection?.fields ?? []).filter((field) => field.type === 'string' || field.type === 'enum').map((field) => field.name);

/** What a `crud` route would send with these rows: a list in its shape, or one record. Hidden fields are left out. */
export function crudPreview(endpoint: EndpointDef, rows: readonly Record<string, unknown>[], total: number, listShape: CrudSettings['listShape']): unknown {
  if (endpoint.type !== 'crud') return null;
  const hidden = new Set(endpoint.hiddenFields ?? []);
  const shown = rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !hidden.has(key))));
  if (endpoint.action === 'list') {
    if (listShape === 'paged') return { items: shown, total, page: 1, pageSize: endpoint.defaultLimit ?? 30 };
    return { [endpoint.collection]: shown, total, skip: 0, limit: shown.length };
  }
  return shown[0] ?? null;
}
