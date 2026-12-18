import type { RequestCtx } from './http.ts';
import type { Endpoint, Scenario, ScenarioCondition } from './schema.ts';
import { BUILTIN_SCENARIOS, SCENARIO_HEADER, type MatchedBy } from './shared/scenarios.ts';
import { parseJsonPath, readJsonPath } from './ws-rules.ts';

export type { MatchedBy };

/** The longest text a `matches` condition tests, so a large header or body cannot make one regular expression slow. */
export const MAX_MATCH_INPUT_CHARS = 10_000;

/** Picks one of an endpoint's own scenario names for `rotation: "sequential" | "random"` (the engine keeps the state). */
export type Rotate = (names: readonly string[]) => string;

export type ScenarioChoice =
  /** No scenario: the endpoint answers as usual. `then` when a hand-over chose the normal response. */
  | { matchedBy: 'normal' | 'then' }
  | { matchedBy: 'header' | 'then' | 'forced' | 'when'; name: string; scenario: Scenario; /** Picked by the endpoint's rotation. */ rotated?: true }
  /** The `x-tempo-scenario` header named a scenario the endpoint does not have. */
  | { matchedBy: 'header'; name: string; unknown: true };

/** The parts of a request a condition can read. */
export interface MatchInput {
  headers: RequestCtx['headers'];
  query: URLSearchParams;
  params: Readonly<Record<string, string>>;
  bodyText: string;
}

const UNREAD = Symbol('unread');

/** The scenario of a definition or a built-in, by name. An endpoint's own scenario wins over a built-in of the same name. */
export function findScenario(endpoint: Endpoint, name: string): Scenario | undefined {
  if (Object.hasOwn(endpoint.scenarios, name)) return endpoint.scenarios[name];
  return Object.hasOwn(BUILTIN_SCENARIOS, name) ? BUILTIN_SCENARIOS[name] : undefined;
}

/** Where an earlier scenario's `then` handed over: a scenario name, or `null` for the normal response. */
export type HandedTo = string | null;

/**
 * Chooses the scenario of one request, in this order: the `x-tempo-scenario` header, where an earlier scenario's `then`
 * handed over, the scenario forced with the admin API, the endpoint's rotation (`sequential` or `random`, over its own
 * scenarios in definition order), the first scenario (in definition order) whose `when` conditions
 * all match, then none. A scenario without conditions, or with an empty list, never matches by itself; nor does a
 * built-in. A hand-over to the normal response stops `when` matches too, so "fail twice, then succeed" stays succeeded.
 */
export function chooseScenario(endpoint: Endpoint, input: MatchInput, forced: string | undefined, handedTo?: HandedTo, rotate?: Rotate): ScenarioChoice {
  const header = input.headers[SCENARIO_HEADER];
  if (typeof header === 'string' && header !== '') {
    const scenario = findScenario(endpoint, header);
    return scenario === undefined ? { matchedBy: 'header', name: header, unknown: true } : { matchedBy: 'header', name: header, scenario };
  }
  if (handedTo === null) return { matchedBy: 'then' };
  if (handedTo !== undefined) {
    const scenario = findScenario(endpoint, handedTo);
    if (scenario !== undefined) return { matchedBy: 'then', name: handedTo, scenario };
  }
  if (forced !== undefined) {
    const scenario = findScenario(endpoint, forced);
    if (scenario !== undefined) return { matchedBy: 'forced', name: forced, scenario };
  }
  const own = Object.keys(endpoint.scenarios);
  if ((endpoint.rotation === 'sequential' || endpoint.rotation === 'random') && rotate !== undefined && own.length > 0) {
    const name = rotate(own);
    const scenario = endpoint.scenarios[name];
    if (scenario !== undefined) // Reported as `when`: the engine picked it by its own rule, not the caller (the app has no separate label for rotation yet).
    return { matchedBy: 'when', name, scenario, rotated: true };
  }
  let body: unknown = UNREAD;
  const readBody = (): unknown => {
    if (body === UNREAD) body = parseBody(input.bodyText);
    return body;
  };
  for (const [name, scenario] of Object.entries(endpoint.scenarios)) {
    const when = scenario.when;
    if (when === undefined || when.length === 0) continue;
    if (when.every((condition) => conditionMatches(condition, input, readBody))) return { matchedBy: 'when', name, scenario };
  }
  return { matchedBy: 'normal' };
}

/** `undefined` when the body is empty or not JSON. */
function parseBody(text: string): unknown {
  if (text === '') return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The text of the request part a condition names, or `undefined` when it is not there. */
function readPart(condition: ScenarioCondition, input: MatchInput, readBody: () => unknown): string | undefined {
  switch (condition.part) {
    case 'header': {
      const value = input.headers[condition.name.toLowerCase()];
      if (value === undefined) return undefined;
      return Array.isArray(value) ? value.join(', ') : value;
    }
    case 'query':
      return input.query.get(condition.name) ?? undefined;
    case 'param':
      return Object.hasOwn(input.params, condition.name) ? input.params[condition.name] : undefined;
    case 'body': {
      const segments = parseJsonPath(condition.name);
      const body = readBody();
      if (segments === undefined || body === undefined) return undefined;
      const found = readJsonPath(body, segments);
      if (!found.found) return undefined;
      return typeof found.value === 'string' ? found.value : JSON.stringify(found.value);
    }
  }
}

/** One condition against the request. Text comparisons are exact and case-sensitive; header names are not. */
export function conditionMatches(condition: ScenarioCondition, input: MatchInput, readBody: () => unknown = () => parseBody(input.bodyText)): boolean {
  const actual = readPart(condition, input, readBody);
  switch (condition.test) {
    case 'present':
      return actual !== undefined;
    case 'missing':
      return actual === undefined;
    case 'equals':
      return actual !== undefined && actual === condition.value;
    case 'contains':
      return actual !== undefined && actual.includes(condition.value ?? '');
    case 'matches': {
      if (actual === undefined) return false;
      const pattern = compilePattern(condition.value ?? '');
      return pattern !== undefined && pattern.test(actual.slice(0, MAX_MATCH_INPUT_CHARS));
    }
  }
}

const patterns = new Map<string, RegExp | undefined>();
const MAX_CACHED_PATTERNS = 500;

/** A `matches` value as a regular expression (no flags), or `undefined` when it is not a valid one. Cached. */
export function compilePattern(source: string): RegExp | undefined {
  if (patterns.has(source)) return patterns.get(source);
  let pattern: RegExp | undefined;
  try {
    pattern = new RegExp(source, 'u');
  } catch {
    pattern = undefined;
  }
  if (patterns.size >= MAX_CACHED_PATTERNS) patterns.clear();
  patterns.set(source, pattern);
  return pattern;
}
