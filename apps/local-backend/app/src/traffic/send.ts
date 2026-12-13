import type { EndpointDef } from '../api/types';

/** The three kinds Send to app sends: a push to a device, a test event to a saved webhook, a message on a live stream. */
export type SendKind = 'push' | 'webhook' | 'realtime';
export const SEND_KINDS: readonly SendKind[] = ['push', 'webhook', 'realtime'];
export const SEND_KIND_NAMES: Record<SendKind, string> = { push: 'Push', webhook: 'Webhook', realtime: 'Realtime' };

export type Platform = 'fcm' | 'apns';
export const PLATFORM_NAMES: Record<Platform, string> = { fcm: 'FCM', apns: 'APNs' };

export interface PushStatus {
  fcm: { configured: boolean; projectId?: string };
  apns: { configured: boolean; keyId?: string; bundleId?: string };
}
export interface PushResult {
  ok: boolean;
  status: number;
  reason?: string;
}
export interface WebhookTarget {
  id: string;
  url: string;
  enabled: boolean;
  retries: { max: number };
}
export interface DeliveryAttempt {
  n: number;
  ms: number;
  code?: number;
  error?: string;
}
export interface Delivery {
  id: string;
  webhookId: string;
  event: string;
  status: 'pending' | 'success' | 'failed' | 'captured';
  attempt: number;
  attempts: DeliveryAttempt[];
}

export interface PushForm {
  platform: Platform;
  token: string;
  title: string;
  body: string;
  data: string;
  sandbox: boolean;
}
export interface RealtimeForm {
  endpoint: string;
  client: string;
  event: string;
  data: string;
}

/** The body of `POST /push/send`, or why it cannot be sent. Title and body may be left out for a silent data push. */
export function pushRequest(form: PushForm): { ok: true; body: Record<string, unknown> } | { ok: false; problem: string } {
  const token = form.token.trim();
  if (token === '') return { ok: false, problem: 'Paste the device token your app registered.' };
  let data: unknown;
  if (form.data.trim() !== '') {
    try {
      data = JSON.parse(form.data);
    } catch {
      return { ok: false, problem: 'Data must be a JSON object.' };
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ok: false, problem: 'Data must be a JSON object.' };
  }
  return {
    ok: true,
    body: {
      platform: form.platform,
      token,
      ...(form.title.trim() === '' ? {} : { title: form.title }),
      ...(form.body.trim() === '' ? {} : { body: form.body }),
      ...(data === undefined ? {} : { data }),
      ...(form.platform === 'apns' ? { sandbox: form.sandbox } : {}),
    },
  };
}

/** What the realtime form sends: JSON when the text is JSON, else the text itself. */
export function messageData(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export function realtimeRequest(form: RealtimeForm): Record<string, unknown> {
  return {
    data: messageData(form.data),
    ...(form.event.trim() === '' ? {} : { event: form.event.trim() }),
    ...(form.client === '' ? {} : { clientId: form.client }),
  };
}

/** The endpoints a message can be sent on: WebSocket and server-sent events. GraphQL sends only what its subscriptions produce. */
export const liveEndpoints = (endpoints: readonly EndpointDef[]): EndpointDef[] =>
  endpoints.filter((endpoint) => endpoint.type === 'websocket' || endpoint.type === 'sse');

/** How a sent item went, as a tone (the shape and colour) and words. */
export interface SentState {
  tone: 'healthy' | 'live' | 'failed';
  text: string;
}

export function pushState(result: PushResult, platform: Platform): SentState {
  return result.ok
    ? { tone: 'healthy', text: `accepted by ${PLATFORM_NAMES[platform]} · ${String(result.status)}` }
    : { tone: 'failed', text: `refused · ${String(result.status)}${result.reason === undefined ? '' : ` · ${result.reason}`}` };
}

/** A webhook delivery: its last attempt's status and time, or that it is still being sent, with retries counted. */
export function deliveryState(delivery: Delivery | undefined, tries: number): SentState {
  if (delivery === undefined) return { tone: 'live', text: 'queued' };
  const last = delivery.attempts.at(-1);
  const outcome = last === undefined ? '' : last.code === undefined ? (last.error ?? 'no response') : `${String(last.code)} · ${String(last.ms)} ms`;
  if (delivery.status === 'success') return { tone: 'healthy', text: outcome };
  if (delivery.status === 'captured') return { tone: 'healthy', text: 'captured by the test kit' };
  if (delivery.status === 'failed') return { tone: 'failed', text: outcome === '' ? 'failed' : `${outcome} · gave up` };
  return { tone: 'live', text: last === undefined ? 'sending' : `${outcome} · retrying ${String(delivery.attempt)} of ${String(tries)}` };
}

export function realtimeState(sent: number): SentState {
  return sent === 0 ? { tone: 'failed', text: 'nobody connected' } : { tone: 'healthy', text: `sent to ${String(sent)}` };
}
