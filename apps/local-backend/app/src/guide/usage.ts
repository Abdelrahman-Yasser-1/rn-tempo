import { useEffect, useState } from 'react';
import type { Api } from '../api/client';
import type { HttpRequest } from '../api/types';

/** Features a person has used, kept on this computer only (T17.J4, J6). Nothing is sent anywhere. */
export const USAGE_FLAGS = [
  'project', 'connect-app', 'trust-https', 'switch-scenario', 'send-request',
  'save-collection', 'add-test', 'run-collection', 'env-secret',
  'replay', 'save-as-scenario', 'simulate-offline', 'proxy-record',
  'snapshot', 'mcp', 'share', 'export-openapi',
] as const;
export type UsageFlag = (typeof USAGE_FLAGS)[number];

const KEY = 'mockyard.usage';
const EVENT = 'mockyard.usage.changed';
/** Requests that reach the backend this long after the app sent one itself (Try it, the runner) are not the person's app. */
export const OWN_REQUEST_MS = 3000;

function isFlag(value: unknown): value is UsageFlag {
  return typeof value === 'string' && (USAGE_FLAGS as readonly string[]).includes(value);
}
export function readUsage(): ReadonlySet<UsageFlag> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter(isFlag) : []);
  } catch { return new Set(); }
}
export function markUsed(flag: UsageFlag): void {
  const used = readUsage();
  if (used.has(flag)) return;
  const next = [...used, flag];
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Progress then lasts for this window only. */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}
/** The features used so far, updated when any part of the app records one. */
export function useUsage(): ReadonlySet<UsageFlag> {
  const [used, setUsed] = useState(readUsage);
  useEffect(() => {
    const update = () => { setUsed(readUsage()); };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener('storage', update); };
  }, []);
  return used;
}

function body(request: HttpRequest): unknown {
  try { return JSON.parse(request.body ?? 'null'); } catch { return null; }
}
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const hasSecret = (value: unknown) => record(value) && Array.isArray(value.variables)
  && value.variables.some((variable: unknown) => record(variable) && variable.secret === true);
const offline = (value: unknown) => record(value) && record(value.faults) && value.faults.offline === true;
const hasChecks = (value: unknown) => record(value) && Array.isArray(value.checks) && value.checks.length > 0;

/** Admin calls that show a feature was used. A screen built later can also call `markUsed` itself. */
const RULES: readonly (readonly [string, RegExp, (data: unknown) => UsageFlag | null])[] = [
  ['PUT', /^\/scenarios\/[^/]+$/, () => 'switch-scenario'],
  ['POST', /^\/runner\/send$/, () => 'send-request'],
  ['POST', /^\/runner\/run$/, () => 'run-collection'],
  ['PUT', /^\/runner\/request$/, (data) => (hasChecks(data) ? 'add-test' : 'save-collection')],
  ['PUT', /^\/runner\/environments\/[^/]+$/, (data) => (hasSecret(data) ? 'env-secret' : null)],
  ['POST', /^\/runner\/save-scenario$/, () => 'save-as-scenario'],
  ['PUT', /^\/(settings\/faults|definition)$/, (data) => (offline(data) ? 'simulate-offline' : null)],
  ['POST', /^\/proxy\/recordings\/apply$/, () => 'proxy-record'],
  ['POST', /^\/snapshots\/[^/]+\/restore$/, () => 'snapshot'],
  ['PUT', /^\/mcp\/settings$/, () => 'mcp'],
  ['POST', /^\/mcp\/token$/, () => 'mcp'],
  ['GET', /^\/openapi$/, () => 'export-openapi'],
];

/** The feature an admin call shows was used, or `null`. */
export function flagForAdmin(request: HttpRequest): UsageFlag | null {
  const path = request.path.split('?')[0] ?? '';
  const rule = RULES.find(([method, pattern]) => method === request.method && pattern.test(path));
  return rule ? rule[2](body(request)) : null;
}

/**
 * The same API, recording real use as it happens (T17.J4): a feature counts when the app made the call that uses it
 * and the call succeeded, not when the checklist was clicked. A request that the app did not send itself (Try it, the
 * runner) and that did not come through a share link marks "connect your app".
 */
export function withUsage(api: Api, now: () => number = Date.now): Api {
  let ownSentAt = Number.NEGATIVE_INFINITY;
  const own = () => { ownSentAt = now(); };
  return {
    ...api,
    listBackends: async () => {
      const list = await api.listBackends();
      if (list.length > 0) markUsed('project');
      return list;
    },
    listDevices: async () => {
      const list = await api.listDevices();
      if (list.devices.some((device) => device.trust === 'trusted')) markUsed('trust-https');
      return list;
    },
    restoreSnapshot: async () => {
      const restored = await api.restoreSnapshot();
      if (restored !== null) markUsed('snapshot');
      return restored;
    },
    tryIt: async (path, request) => {
      own();
      const reply = await api.tryIt(path, request);
      own();
      markUsed('send-request');
      return reply;
    },
    admin: async (path, request) => {
      const flag = flagForAdmin(request);
      const sends = flag === 'send-request' || flag === 'run-collection';
      if (sends) own();
      const reply = await api.admin(path, request);
      if (sends) own();
      if (flag !== null && reply.status < 400) markUsed(flag);
      return reply;
    },
    onRequest: (handler) => api.onRequest((event) => {
      if (event.entry.source !== 'shared' && now() - ownSentAt > OWN_REQUEST_MS) markUsed('connect-app');
      handler(event);
    }),
  };
}
