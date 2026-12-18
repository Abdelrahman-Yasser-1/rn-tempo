import type { Definition } from '../api/types';

import { applyOauth, oauthChanges, oauthFormFrom, oauthProblems, type OauthForm, type OauthProblems } from './oauth';
import { responsesChanges, responsesFormFrom, responsesProblems, type ResponsesForm, type ResponsesProblems } from './responses';
import { applySimulate, simulateChanges, simulateFormFrom, simulateProblems, type SimulateForm, type SimulateProblems } from './simulate';

/** The CORS rules as `backend.json` keeps them (`engine/src/schema.ts`, CorsSchema). */
export interface CorsDef {
  origins?: '*' | string[];
  methods?: string[];
  headers?: string[];
  exposeHeaders?: string[];
  credentials?: boolean;
  maxAge?: number;
}

export interface CorsForm {
  on: boolean;
  /** Every origin (`*`) instead of the list. */
  any: boolean;
  origins: string[];
  credentials: boolean;
  maxAge: string;
}

/**
 * The settings the single save bar writes, kept as typed text until saved: Server and HTTPS (S2), Responses, Simulate
 * (S3) and Sign-in and OAuth (S4: the OAuth mock, the token lifetimes and the upload limit). All of them live in
 * `backend.json`. The response defaults go out in `PUT /settings/responses` (`definitionFrom` leaves them as they were);
 * the rest in one `PUT /definition`.
 */
export interface SettingsForm {
  port: string;
  https: boolean;
  /** Listen on every address (a phone on Wi-Fi can reach it) or only on this computer. A missing field means on. */
  listenOnNetwork: boolean;
  publicAccess: 'open' | 'key';
  cors: CorsForm;
  accessMin: string;
  refreshDays: string;
  maxMb: string;
  simulate: SimulateForm;
  oauth: OauthForm;
  responses: ResponsesForm;
}

const MB = 1024 * 1024;
/** The same rule the engine applies to an origin: a scheme and a host, no path. */
export const ORIGIN = /^https?:\/\/[A-Za-z0-9.[\]:-]+$/;

export const whole = (text: string, min: number, max: number): number | null =>
  /^\d{1,7}$/.test(text.trim()) && Number(text) >= min && Number(text) <= max ? Number(text) : null;

export function formFrom(definition: Definition): SettingsForm {
  const cors = definition.cors as CorsDef | undefined;
  return {
    port: String(definition.port ?? 8443),
    https: definition.https ?? true,
    listenOnNetwork: definition.listenOnNetwork ?? true,
    publicAccess: definition.publicAccess ?? 'open',
    cors: {
      on: cors !== undefined,
      any: cors === undefined || cors.origins === undefined || cors.origins === '*',
      origins: Array.isArray(cors?.origins) ? cors.origins : [],
      credentials: cors?.credentials === true,
      maxAge: String(cors?.maxAge ?? 600),
    },
    accessMin: String(definition.auth?.accessTtlMin ?? 30),
    refreshDays: String(definition.auth?.refreshTtlDays ?? 30),
    maxMb: String(Math.round((definition.media?.maxBytes ?? 100 * MB) / MB)),
    simulate: simulateFormFrom(definition),
    oauth: oauthFormFrom(definition),
    responses: responsesFormFrom(definition),
  };
}

/** One problem per field that can't be saved, keyed by the field. */
export type Problems = Partial<Record<'port' | 'origins' | 'maxAge' | 'accessMin' | 'refreshDays' | 'maxMb', string>> & SimulateProblems & OauthProblems & ResponsesProblems;

export function problemsOf(form: SettingsForm): Problems {
  const problems: Problems = { ...simulateProblems(form.simulate), ...oauthProblems(form.oauth), ...responsesProblems(form.responses) };
  if (whole(form.port, 1, 65_535) === null) problems.port = 'A port is a whole number from 1 to 65535.';
  if (form.cors.on) {
    const origins = form.cors.origins.map((origin) => origin.trim());
    const bad = origins.find((origin) => !ORIGIN.test(origin));
    if (!form.cors.any && origins.length === 0) problems.origins = 'Add at least one origin, or allow every origin.';
    else if (!form.cors.any && bad !== undefined) problems.origins = `${bad === '' ? 'An empty origin' : bad} is not an origin. It looks like https://app.example.com, with no path.`;
    else if (form.cors.any && form.cors.credentials) problems.origins = 'Cookies need a list of origins. A browser refuses them for every origin.';
    if (whole(form.cors.maxAge, 0, 86_400) === null) problems.maxAge = 'Seconds, from 0 to 86400.';
  }
  if (whole(form.accessMin, 1, 525_600) === null) problems.accessMin = 'Minutes, from 1 to 525600.';
  if (whole(form.refreshDays, 1, 3650) === null) problems.refreshDays = 'Days, from 1 to 3650.';
  if (whole(form.maxMb, 1, 100_000) === null) problems.maxMb = 'Megabytes, from 1 to 100000.';
  return problems;
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item, index) => item.trim() === b[index]?.trim());

/** What changed, in the words the save bar names, in the order the page shows them. */
export function changesOf(base: SettingsForm, form: SettingsForm): string[] {
  const changed: string[] = [];
  if (form.port.trim() !== base.port) changed.push('port');
  if (form.https !== base.https) changed.push('HTTPS');
  if (form.listenOnNetwork !== base.listenOnNetwork) changed.push('listen on your network');
  if (form.publicAccess !== base.publicAccess) changed.push('public API access');
  if (form.cors.on !== base.cors.on) changed.push('CORS');
  else if (form.cors.on) {
    if (form.cors.any !== base.cors.any || (!form.cors.any && !sameList(form.cors.origins, base.cors.origins))) changed.push('CORS origins');
    if (form.cors.credentials !== base.cors.credentials) changed.push('CORS cookies');
    if (form.cors.maxAge.trim() !== base.cors.maxAge) changed.push('preflight cache');
  }
  changed.push(...responsesChanges(base.responses, form.responses));
  changed.push(...simulateChanges(base.simulate, form.simulate));
  changed.push(...oauthChanges(base.oauth, form.oauth));
  if (form.accessMin.trim() !== base.accessMin) changed.push('access token lifetime');
  if (form.refreshDays.trim() !== base.refreshDays) changed.push('refresh token lifetime');
  if (form.maxMb.trim() !== base.maxMb) changed.push('largest upload');
  return changed;
}

/** The port, HTTPS and the network bind apply when the backend starts; everything else here the engine reloads at once. */
export function needsRestart(base: SettingsForm, form: SettingsForm): boolean {
  return form.port.trim() !== base.port || form.https !== base.https || form.listenOnNetwork !== base.listenOnNetwork;
}

/** The definition to save: the form's values over the definition read, keeping every other key as it was. */
export function definitionFrom(definition: Definition, form: SettingsForm, team: boolean): Definition {
  const { cors: previous, ...rest } = definition;
  const before = (previous ?? {}) as CorsDef;
  const cors: CorsDef | undefined = form.cors.on
    ? {
        ...before,
        origins: form.cors.any ? '*' : form.cors.origins.map((origin) => origin.trim()),
        credentials: form.cors.credentials,
        maxAge: whole(form.cors.maxAge, 0, 86_400) ?? 600,
      }
    : undefined;
  const simulated = applySimulate({
    ...rest,
    port: whole(form.port, 1, 65_535) ?? 8443,
    https: form.https,
    ...(team || form.publicAccess !== (definition.publicAccess ?? 'open') ? { publicAccess: form.publicAccess } : {}),
    ...(form.listenOnNetwork !== (definition.listenOnNetwork ?? true) ? { listenOnNetwork: form.listenOnNetwork } : {}),
    auth: { ...definition.auth, accessTtlMin: whole(form.accessMin, 1, 525_600) ?? 30, refreshTtlDays: whole(form.refreshDays, 1, 3650) ?? 30 },
    media: { ...definition.media, maxBytes: (whole(form.maxMb, 1, 100_000) ?? 100) * MB },
    ...(cors === undefined ? {} : { cors }),
  }, form.simulate);
  return applyOauth(simulated, form.oauth);
}

export type CorsCheck = { pass: true; text: string } | { pass: false; text: string };

/** Would a browser page on `typed` be allowed to call the backend with these CORS rules? Origins match exactly, as in the engine. */
export function checkOrigin(cors: CorsForm, typed: string): CorsCheck {
  let origin = typed.trim();
  try {
    origin = new URL(origin).origin;
  } catch {
    return { pass: false, text: `${typed.trim() === '' ? 'Paste an origin first' : `${typed.trim()} is not an address`}. An origin looks like https://app.example.com.` };
  }
  if (!cors.on) return { pass: false, text: `Blocked. CORS is off, so a browser refuses calls from ${origin}.` };
  if (cors.any) return { pass: true, text: `Allowed. Every origin may call this backend${cors.credentials ? '' : ', without cookies'}.` };
  return cors.origins.some((item) => item.trim() === origin)
    ? { pass: true, text: `Allowed. ${origin} is in the list.` }
    : { pass: false, text: `Blocked. ${origin} is not in the list. Origins must match exactly, port included.` };
}
