import type { AdminRoute } from './admin.ts';
import type { Engine } from './engine.ts';
import { jsonReply, problemReply, readJson, type Reply } from './http.ts';
import type { Manager } from './manager.ts';
import { scenarioFromResponse } from './runner/save-scenario.ts';
import { RunnerSendError } from './runner/send.ts';
import type { Backend } from './schema.ts';
import type { ProxyApplyResult, ProxyRecording, RunnerResponse } from './shared/admin-api.ts';
import { redactDeep } from './shared/redact.ts';
import { BUILTIN_SCENARIOS } from './shared/scenarios.ts';

/** How many recordings are kept (one per method, path and status). The oldest goes first. */
export const MAX_RECORDINGS = 200;

/** Response headers that may carry a credential: a recording never keeps them, whatever their value. */
const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|www-authenticate)$|token|secret|key|password|session|auth/i;

export const recordingKey = (method: string, path: string, status: number): string => `${method} ${path} ${String(status)}`;

/** Proxied responses kept while `proxy.record` is on (T17.H2), until they are turned into endpoints or cleared. In memory only. */
export class ProxyRecorder {
  private readonly items = new Map<string, ProxyRecording>();

  /** Keeps one proxied response: the newest for each method, path and status wins, and the count says how many came. */
  add(method: string, path: string, response: RunnerResponse, now: Date): ProxyRecording {
    const key = recordingKey(method, path, response.status);
    const previous = this.items.get(key);
    let recording: ProxyRecording = { key, method, path, status: response.status, count: (previous?.count ?? 0) + 1, at: now.toISOString(), headers: {}, droppedHeaders: [] };
    try {
      const { scenario, droppedHeaders } = scenarioFromResponse({ status: response.status, headers: response.headers, encoding: response.encoding, body: response.body, truncated: response.truncated });
      const headers: Record<string, string> = {};
      const dropped = new Set(droppedHeaders);
      for (const [name, value] of Object.entries(scenario.headers ?? {})) {
        if (SECRET_HEADER.test(name)) dropped.add(name);
        else headers[name] = value;
      }
      recording = { ...recording, headers, droppedHeaders: [...dropped].sort(), ...(scenario.body === undefined ? {} : { body: redactDeep(scenario.body) }) };
    } catch (error) {
      if (!(error instanceof RunnerSendError)) throw error;
      recording = { ...recording, problem: error.message };
    }
    this.items.delete(key);
    this.items.set(key, recording);
    while (this.items.size > MAX_RECORDINGS) {
      const oldest = this.items.keys().next().value;
      if (oldest === undefined) break;
      this.items.delete(oldest);
    }
    return recording;
  }

  /** By path, then method, then status. */
  list(): ProxyRecording[] {
    return [...this.items.values()].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method) || a.status - b.status);
  }

  remove(keys: Iterable<string>): void {
    for (const key of keys) this.items.delete(key);
  }

  clear(): void {
    this.items.clear();
  }
}

/** A scenario name for a recorded status that the endpoint doesn't use yet: `status404`, then `status404-2`. */
function freeName(status: number, taken: Set<string>): string {
  const base = `status${String(status)}`;
  let name = base;
  for (let index = 2; taken.has(name) || Object.hasOwn(BUILTIN_SCENARIOS, name); index += 1) name = `${base}-${String(index)}`;
  taken.add(name);
  return name;
}

/** An endpoint id from the method and path (`get.api.orders`), made unique among the ids in use. */
function freeId(method: string, path: string, taken: Set<string>): string {
  const base = `${method.toLowerCase()}${path === '/' ? '.root' : path.replaceAll('/', '.')}`.slice(0, 190);
  let id = base;
  for (let index = 2; taken.has(id); index += 1) id = `${base}-${String(index)}`;
  taken.add(id);
  return id;
}

/** The endpoint path for a recorded request path, or why it cannot be one. */
function endpointPath(path: string, basePath: string | undefined): { path: string } | { problem: string } {
  let rest = path;
  if (basePath !== undefined && basePath !== '') {
    if (path !== basePath && !path.startsWith(`${basePath}/`)) return { problem: `The path is outside the base path ${basePath}, so no endpoint can answer it.` };
    rest = path.slice(basePath.length) || '/';
  }
  const parts = rest.split('/');
  if (parts.some((part) => part.startsWith(':') || part.includes('*'))) return { problem: 'The path has a part that starts with ":" or holds "*", which an endpoint path reads as a pattern.' };
  if (rest.includes('//') || parts.includes('..') || /[\s?#]/.test(rest)) return { problem: 'The path cannot be an endpoint path.' };
  return { path: rest };
}

interface Plan {
  result: ProxyApplyResult;
  /** Applies the plan to a draft definition. */
  edit: (draft: { endpoints?: unknown[] }) => void;
  /** The recordings the plan uses, to remove once it is saved. */
  used: string[];
}

/**
 * What turning recordings into mocks does: a request path with no endpoint becomes a static endpoint that answers the
 * lowest 2xx status recorded (or the lowest status when none is 2xx), and each other status becomes a scenario. A path
 * that a static endpoint answers already gets scenarios. Recordings that cannot be used are listed with the reason.
 */
export function planApply(engine: Engine, recordings: ProxyRecording[]): Plan {
  const definition: Backend = engine.definition;
  const result: ProxyApplyResult = { created: [], scenarios: [], skipped: [] };
  const used: string[] = [];
  const ids = new Set(definition.endpoints.map((endpoint) => endpoint.id));
  const newEndpoints: Record<string, unknown>[] = [];
  const addedScenarios = new Map<string, Record<string, unknown>>();
  const groups = new Map<string, ProxyRecording[]>();
  for (const recording of recordings) {
    if (recording.problem !== undefined) {
      result.skipped.push({ key: recording.key, reason: recording.problem });
      continue;
    }
    const group = `${recording.method} ${recording.path}`;
    groups.set(group, [...(groups.get(group) ?? []), recording]);
  }
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.status - b.status);
    const first = sorted[0];
    if (first === undefined) continue;
    const skipAll = (reason: string): void => {
      for (const recording of sorted) result.skipped.push({ key: recording.key, reason });
    };
    const scenarioOf = (recording: ProxyRecording): Record<string, unknown> => ({
      status: recording.status,
      ...(Object.keys(recording.headers).length === 0 ? {} : { headers: recording.headers }),
      ...(recording.body === undefined ? {} : { body: recording.body }),
    });
    const match = engine.router.match(first.method, first.path);
    if (match.kind === 'found') {
      const endpoint = match.route.endpoint;
      if (endpoint.type !== 'static') {
        skipAll(`A ${endpoint.type} endpoint (${endpoint.id}) answers this path, so recorded responses are not added to it.`);
        continue;
      }
      const taken = new Set([...Object.keys(endpoint.scenarios), ...Object.keys(addedScenarios.get(endpoint.id) ?? {})]);
      const added = addedScenarios.get(endpoint.id) ?? {};
      for (const recording of sorted) {
        const name = freeName(recording.status, taken);
        added[name] = scenarioOf(recording);
        result.scenarios.push({ endpointId: endpoint.id, name, status: recording.status });
        used.push(recording.key);
      }
      addedScenarios.set(endpoint.id, added);
      continue;
    }
    const where = endpointPath(first.path, definition.basePath);
    if ('problem' in where) {
      skipAll(where.problem);
      continue;
    }
    const normal = sorted.find((recording) => recording.status >= 200 && recording.status < 300) ?? first;
    const id = freeId(first.method, where.path, ids);
    const scenarios: Record<string, unknown> = {};
    const taken = new Set<string>();
    for (const recording of sorted) {
      if (recording === normal) continue;
      const name = freeName(recording.status, taken);
      scenarios[name] = scenarioOf(recording);
      result.scenarios.push({ endpointId: id, name, status: recording.status });
    }
    newEndpoints.push({
      id,
      type: 'static',
      method: first.method,
      path: where.path,
      summary: 'Recorded from the proxy',
      status: normal.status,
      ...(Object.keys(normal.headers).length === 0 ? {} : { headers: normal.headers }),
      ...(normal.body === undefined ? {} : { body: normal.body }),
      ...(Object.keys(scenarios).length === 0 ? {} : { scenarios }),
    });
    result.created.push({ id, method: first.method, path: where.path, status: normal.status });
    used.push(...sorted.map((recording) => recording.key));
  }
  return {
    result,
    used,
    edit: (draft) => {
      const endpoints = (draft.endpoints ??= []) as Record<string, unknown>[];
      for (const [endpointId, added] of addedScenarios) {
        const endpoint = endpoints.find((candidate) => candidate.id === endpointId);
        if (endpoint === undefined) continue;
        const scenarios = (endpoint.scenarios ??= {}) as Record<string, unknown>;
        Object.assign(scenarios, added);
      }
      endpoints.push(...newEndpoints);
    },
  };
}

/** Reads `{ "keys"?: [...] }` of `POST /proxy/recordings/apply`: the recordings to use, or all of them. */
function chosen(value: unknown, all: ProxyRecording[]): ProxyRecording[] | string {
  if (value === undefined || value === null) return all;
  if (typeof value !== 'object' || Array.isArray(value)) return 'Send { "keys": [...] } with the recordings to use, or {} for all of them.';
  const raw = value as Record<string, unknown>;
  const unknown = Object.keys(raw).find((key) => key !== 'keys');
  if (unknown !== undefined) return `"${unknown}" is not part of this request. Send { "keys": [...] }.`;
  if (raw.keys === undefined) return all;
  if (!Array.isArray(raw.keys) || !raw.keys.every((key) => typeof key === 'string')) return '"keys" is a list of recording keys, like "GET /api/orders 200".';
  const keys = new Set(raw.keys as string[]);
  const missing = [...keys].find((key) => !all.some((recording) => recording.key === key));
  if (missing !== undefined) return `There is no recording "${missing}".`;
  return all.filter((recording) => keys.has(recording.key));
}

/** `GET /proxy/recordings` (viewer), `POST /proxy/recordings/apply` and `DELETE /proxy/recordings` (editor). */
export function adminProxyRoutes(engine: Engine, manager: Manager, errorReply: (error: unknown) => Reply): AdminRoute[] {
  const listing = (): Reply => jsonReply(200, { recording: engine.definition.proxy?.record === true && engine.definition.proxy.enabled, recordings: engine.recordings.list() });
  return [
    { method: 'GET', pattern: '/proxy/recordings', handler: () => listing() },
    {
      method: 'POST',
      pattern: '/proxy/recordings/apply',
      handler: async (ctx) => {
        let value: unknown;
        if (ctx.bodyText.trim() !== '') {
          const parsed = readJson(ctx);
          if (!parsed.ok) return parsed.reply;
          value = parsed.value;
        }
        const picked = chosen(value, engine.recordings.list());
        if (typeof picked === 'string') return problemReply(400, { detail: picked });
        if (picked.length === 0) return problemReply(400, { detail: 'There are no recordings to use. Turn on "record" in the proxy settings and use the app first.' });
        const plan = planApply(engine, picked);
        if (plan.used.length > 0) {
          try {
            await manager.edit((draft) => plan.edit(draft as { endpoints?: unknown[] }));
          } catch (error) {
            return errorReply(error);
          }
          engine.recordings.remove(plan.used);
        }
        return jsonReply(200, plan.result);
      },
    },
    {
      method: 'DELETE',
      pattern: '/proxy/recordings',
      handler: () => {
        engine.recordings.clear();
        return listing();
      },
    },
  ];
}
