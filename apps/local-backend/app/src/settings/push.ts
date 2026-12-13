import { splitList } from '../lib/integrations';

/** A webhook as `GET /webhooks` reads it: the address masked to `scheme://host/…`, header values hidden, never the secret. */
export interface WebhookView {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  delayMs?: number;
  retries: { max: number; backoff?: string; baseMs: number };
  headers?: Record<string, string>;
  /** A body template; kept as it is, since this page doesn't edit it. */
  body?: unknown;
  secretConfigured: boolean;
}

/** A target as the editor keeps it, typed text until saved. `editing` is the id of the saved webhook, `null` for a new one. */
export interface WebhookForm {
  editing: string | null;
  id: string;
  url: string;
  events: string;
  enabled: boolean;
  retries: string;
  firstRetryMs: string;
  delayMs: string;
  headers: string;
  /** What the editor doesn't show, carried over from the saved webhook. */
  body?: unknown;
}

export const NEW_WEBHOOK: WebhookForm = { editing: null, id: '', url: '', events: 'products.created', enabled: true, retries: '3', firstRetryMs: '1000', delayMs: '0', headers: '' };

const WEBHOOK_ID = /^[a-z][a-z0-9_-]{0,62}$/;
const EVENT = /^(?:\*|[A-Za-z][A-Za-z0-9_.:-]{0,63}\*?)$/;
const HEADER_NAME = /^[A-Za-z0-9-]{1,100}$/;
const SERVER_HEADERS = new Set(['host', 'content-length', 'transfer-encoding', 'connection', 'keep-alive', 'upgrade', 'te', 'trailer']);

const whole = (text: string, min: number, max: number): number | null => (/^\d{1,7}$/.test(text.trim()) && Number(text) >= min && Number(text) <= max ? Number(text) : null);

/** The editor's form for a saved webhook read in full (its address and headers as written). */
export function webhookFormFrom(hook: WebhookView): WebhookForm {
  return {
    editing: hook.id,
    id: hook.id,
    url: hook.url,
    events: hook.events.join(', '),
    enabled: hook.enabled,
    retries: String(hook.retries.max),
    firstRetryMs: String(hook.retries.baseMs),
    delayMs: String(hook.delayMs ?? 0),
    headers: Object.entries(hook.headers ?? {}).map(([name, value]) => `${name}: ${value}`).join('\n'),
    ...(hook.body === undefined ? {} : { body: hook.body }),
  };
}

export type WebhookBody = Record<string, unknown>;

/**
 * The body `POST /webhooks` or `PUT /webhooks/:id` takes, or the first problem the engine would refuse, said plainly.
 * The engine checks the address against its outbound rules itself.
 */
export function webhookBody(form: WebhookForm): { ok: true; body: WebhookBody } | { ok: false; problem: string } {
  const id = form.id.trim();
  if (!WEBHOOK_ID.test(id)) return { ok: false, problem: 'An id starts with a lowercase letter and holds lowercase letters, digits, "-" and "_".' };
  const url = form.url.trim();
  if (url === '') return { ok: false, problem: 'Write the address the events are sent to.' };
  const events = splitList(form.events);
  if (events.length === 0) return { ok: false, problem: 'Name at least one event, such as products.created, products.* or *.' };
  const badEvent = events.find((event) => !EVENT.test(event));
  if (badEvent !== undefined) return { ok: false, problem: `${badEvent} is not an event. Write a name like products.created, a prefix like products.* or *.` };
  const retries = whole(form.retries, 0, 10);
  if (retries === null) return { ok: false, problem: 'Retries is a number from 0 to 10.' };
  const firstRetry = whole(form.firstRetryMs, 10, 60_000);
  if (firstRetry === null) return { ok: false, problem: 'The first retry waits 10 to 60000 milliseconds.' };
  const delay = whole(form.delayMs, 0, 60_000);
  if (delay === null) return { ok: false, problem: 'The delay is 0 to 60000 milliseconds.' };
  const headers: Record<string, string> = {};
  for (const line of form.headers.split('\n').filter((entry) => entry.trim() !== '')) {
    const at = line.indexOf(':');
    const name = line.slice(0, at).trim();
    if (at < 1 || !HEADER_NAME.test(name)) return { ok: false, problem: 'Write headers as "Name: value", one per line.' };
    const lower = name.toLowerCase();
    if (lower.startsWith('x-tempo-') || SERVER_HEADERS.has(lower)) return { ok: false, problem: `The header ${name} is set by the server.` };
    headers[name] = line.slice(at + 1).trim();
  }
  return {
    ok: true,
    body: {
      id,
      url,
      events,
      enabled: form.enabled,
      retries: { max: retries, backoff: 'exponential', baseMs: firstRetry },
      ...(delay > 0 ? { delayMs: delay } : {}),
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      ...(form.body === undefined ? {} : { body: form.body }),
    },
  };
}

const seconds = (ms: number): string => (ms < 1000 ? `${String(ms)} ms` : `${String(Math.round(ms / 100) / 10)} s`);

/** How a target retries, in words: "3 retries: 1 s, 2 s, 4 s" (each wait doubles, with some jitter, at most 5 minutes). */
export function retriesText(retries: { max: number; baseMs: number }): string {
  if (retries.max === 0) return 'no retries';
  const waits = Array.from({ length: Math.min(retries.max, 3) }, (_item, index) => seconds(Math.min(retries.baseMs * 2 ** index, 300_000)));
  return `${String(retries.max)} ${retries.max === 1 ? 'retry' : 'retries'}: ${waits.join(', ')}${retries.max > 3 ? ', …' : ''}`;
}
