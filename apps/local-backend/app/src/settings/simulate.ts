import type { Definition, LatencyDef, NetworkDef } from '../api/types';
import { percentToRate, wholeIn } from '../lib/integrations';
import { blankLatency, blankNetwork, latencyFormFrom, latencyFrom, networkFormFrom, networkFrom, PRESETS, type LatencyForm, type NetworkForm } from '../lib/network';

/** The faults of `backend.json` (`engine/src/schema.ts`, FaultsSchema). */
export interface FaultsDef {
  rateLimit?: { requests: number; perSeconds: number; key?: CountedBy } | null;
  failureRate?: number;
  failureStatus?: number;
  failureBody?: unknown;
  dropRate?: number;
  offline?: boolean;
  slowUpload?: number;
  slowDownload?: number;
}
export type CountedBy = 'ip' | 'user' | 'global';
export type SessionMode = 'bearer' | 'cookie' | 'both';

/** What the simulation of a backend is made of: the keys of `GET /settings/network` and `GET /settings/faults`. */
export interface Simulated {
  network?: NetworkDef;
  latency?: { default?: LatencyDef };
  testMode?: boolean;
  faults?: FaultsDef;
}

/**
 * Simulate (S3) as the save bar keeps it: the network preset (Offline is a fault the design shows as a preset), the default
 * delay, the faults, test mode and the session mode, as typed text until saved.
 */
export interface SimulateForm {
  network: NetworkForm;
  offline: boolean;
  latency: LatencyForm;
  failRate: string;
  failStatus: string;
  dropRate: string;
  limit: { on: boolean; requests: string; perSeconds: string; key: CountedBy };
  /** Slower uploads and downloads have no control here; they are kept, and Turn off clears them. */
  slow: { upload?: number; download?: number };
  testMode: boolean;
  session: SessionMode;
}

export type SimulateProblems = Partial<Record<'network' | 'delay' | 'failRate' | 'failStatus' | 'dropRate' | 'limit', string>>;

const percent = (rate: number | undefined): string => (rate === undefined ? '0' : String(Math.round(rate * 1000) / 10));
const faultsOf = (faults: unknown): FaultsDef => (typeof faults === 'object' && faults !== null ? faults : {});
/** A copy of an object without some of its keys. */
const without = <T extends object>(value: T, drop: readonly string[]): T => {
  const entries: [string, unknown][] = Object.entries(value);
  return Object.fromEntries(entries.filter(([key]) => !drop.includes(key))) as T;
};
const MANAGED_FAULTS = ['rateLimit', 'failureRate', 'failureStatus', 'dropRate', 'offline', 'slowUpload', 'slowDownload'] as const;

export function simulateFormFrom(definition: Definition): SimulateForm {
  const faults = faultsOf(definition.faults);
  return {
    network: networkFormFrom(definition.network, 'instant'),
    offline: faults.offline === true,
    latency: latencyFormFrom(definition.latency?.default, 'none'),
    failRate: percent(faults.failureRate),
    failStatus: String(faults.failureStatus ?? 500),
    dropRate: percent(faults.dropRate),
    limit: { on: faults.rateLimit != null, requests: String(faults.rateLimit?.requests ?? 60), perSeconds: String(faults.rateLimit?.perSeconds ?? 60), key: faults.rateLimit?.key ?? 'ip' },
    slow: { ...(faults.slowUpload === undefined ? {} : { upload: faults.slowUpload }), ...(faults.slowDownload === undefined ? {} : { download: faults.slowDownload }) },
    testMode: definition.testMode === true,
    session: definition.auth?.mode ?? 'bearer',
  };
}

export function simulateProblems(form: SimulateForm): SimulateProblems {
  const problems: SimulateProblems = {};
  const network = networkFrom(form.network);
  if (!form.offline && !network.ok) problems.network = network.message;
  const delay = latencyFrom(form.latency);
  if (!delay.ok) problems.delay = delay.message;
  if (percentToRate(form.failRate) === null) problems.failRate = 'A percentage from 0 to 100.';
  if (wholeIn(form.failStatus, 400, 599) === null) problems.failStatus = 'A status from 400 to 599.';
  if (percentToRate(form.dropRate) === null) problems.dropRate = 'A percentage from 0 to 100.';
  if (form.limit.on && (wholeIn(form.limit.requests, 1, 1_000_000) === null || wholeIn(form.limit.perSeconds, 1, 86_400) === null)) {
    problems.limit = 'Requests from 1 to 1000000, in 1 to 86400 seconds.';
  }
  return problems;
}

/** The settings a form describes, over the faults read (to keep `failureBody`). A value that can't be read counts as nothing. */
export function simulatedFrom(form: SimulateForm, previous: FaultsDef = {}): Simulated {
  const network = networkFrom(form.network);
  const delay = latencyFrom(form.latency);
  const failureRate = percentToRate(form.failRate) ?? 0;
  const dropRate = percentToRate(form.dropRate) ?? 0;
  const status = wholeIn(form.failStatus, 400, 599) ?? 500;
  const faults: FaultsDef = {
    ...without(previous, MANAGED_FAULTS),
    ...(form.limit.on ? { rateLimit: { requests: wholeIn(form.limit.requests, 1, 1_000_000) ?? 60, perSeconds: wholeIn(form.limit.perSeconds, 1, 86_400) ?? 60, key: form.limit.key } } : {}),
    ...(failureRate > 0 ? { failureRate, ...(status === 500 && previous.failureStatus === undefined ? {} : { failureStatus: status }) } : {}),
    ...(dropRate > 0 ? { dropRate } : {}),
    ...(form.offline ? { offline: true } : {}),
    ...(form.slow.upload === undefined ? {} : { slowUpload: form.slow.upload }),
    ...(form.slow.download === undefined ? {} : { slowDownload: form.slow.download }),
  };
  const net = network.ok ? network.value : undefined;
  const instant = net === undefined || (net.preset === 'instant' && Object.keys(net).length === 1);
  return {
    ...(instant ? {} : { network: net }),
    ...(delay.ok && delay.value !== undefined ? { latency: { default: delay.value } } : {}),
    ...(form.testMode ? { testMode: true } : {}),
    ...(Object.keys(faults).length === 0 ? {} : { faults }),
  };
}

/** The definition with the form's simulation and session mode, every other key kept. */
export function applySimulate(definition: Definition, form: SimulateForm): Definition {
  const rest = without(definition, ['network', 'latency', 'testMode', 'faults', 'auth']);
  const auth = definition.auth;
  const authRest = without(auth ?? {}, ['mode']);
  const nextAuth = form.session === 'bearer' ? authRest : { ...authRest, mode: form.session };
  return {
    ...rest,
    ...simulatedFrom(form, faultsOf(definition.faults)),
    ...(auth === undefined && form.session === 'bearer' ? {} : { auth: nextAuth }),
  };
}

const sameNetwork = (a: NetworkForm, b: NetworkForm) => a.preset === b.preset && a.down.trim() === b.down.trim() && a.up.trim() === b.up.trim() && a.timeout.trim() === b.timeout.trim();
const sameDelay = (a: LatencyForm, b: LatencyForm) =>
  a.mode === b.mode && (a.mode !== 'fixed' || a.fixed.trim() === b.fixed.trim()) && (a.mode !== 'range' || (a.min.trim() === b.min.trim() && a.max.trim() === b.max.trim()));

/** What changed in Simulate, in the words the save bar names. */
export function simulateChanges(base: SimulateForm, form: SimulateForm): string[] {
  const changed: string[] = [];
  if (form.offline !== base.offline || (!form.offline && !sameNetwork(base.network, form.network))) changed.push('network');
  if (!sameDelay(base.latency, form.latency)) changed.push('delay');
  const rate = percentToRate(form.failRate);
  if (rate !== percentToRate(base.failRate) || ((rate ?? 0) > 0 && form.failStatus.trim() !== base.failStatus)) changed.push('server errors');
  if (percentToRate(form.dropRate) !== percentToRate(base.dropRate)) changed.push('dropped connections');
  const limit = form.limit;
  if (limit.on !== base.limit.on || (limit.on && (limit.requests.trim() !== base.limit.requests || limit.perSeconds.trim() !== base.limit.perSeconds || limit.key !== base.limit.key))) changed.push('rate limit');
  if (form.slow.upload !== base.slow.upload || form.slow.download !== base.slow.download) changed.push('slow transfers');
  if (form.testMode !== base.testMode) changed.push('test mode');
  if (form.session !== base.session) changed.push('session mode');
  return changed;
}

/** The form with every simulation off. Test mode and the session mode are not simulations and stay as they are. */
export function simulationOff(form: SimulateForm): SimulateForm {
  return { ...form, network: blankNetwork('instant'), offline: false, latency: blankLatency('none'), failRate: '0', dropRate: '0', limit: { ...form.limit, on: false }, slow: {} };
}

const NETWORK_WORDS: Record<NetworkDef['preset'], string> = { instant: 'speed limit', wifi: 'Fast Wi-Fi', '4g': '4G', '3g-slow': 'Slow 3G', timeout: 'Timeouts', custom: 'Custom network' };

/** What is simulated, one short phrase each, in the order the notice reads them. Empty when nothing is. */
export function simulationOf(simulated: Omit<Simulated, 'faults'> & { faults?: unknown }): string[] {
  const parts: string[] = [];
  const faults = faultsOf(simulated.faults);
  if (faults.offline === true) parts.push('Offline');
  const network = simulated.network;
  if (network !== undefined && (network.preset !== 'instant' || Object.keys(network).length > 1)) parts.push(NETWORK_WORDS[network.preset]);
  const delay = simulated.latency?.default;
  if (delay !== undefined) parts.push('fixedMs' in delay ? `${String(delay.fixedMs)} ms delay` : `${String(delay.minMs)} to ${String(delay.maxMs)} ms delay`);
  if ((faults.failureRate ?? 0) > 0) {
    const status = faults.failureStatus ?? 500;
    parts.push(`${percent(faults.failureRate)}% ${status === 500 ? 'server errors (500)' : `errors (${String(status)})`}`);
  }
  if ((faults.dropRate ?? 0) > 0) parts.push(`${percent(faults.dropRate)}% dropped connections`);
  if (faults.rateLimit != null) parts.push(`rate limit ${String(faults.rateLimit.requests)} per ${String(faults.rateLimit.perSeconds)} s`);
  if (faults.slowUpload !== undefined || faults.slowDownload !== undefined) parts.push('slow transfers');
  return parts;
}

/** The label of a preset on the Network row: the design calls no simulation "None". */
export const presetLabel = (preset: NetworkDef['preset']): string => (preset === 'instant' ? 'None' : (PRESETS.find((item) => item.value === preset)?.label ?? preset));
