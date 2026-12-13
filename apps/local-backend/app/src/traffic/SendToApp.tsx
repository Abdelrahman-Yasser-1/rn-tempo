import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { BackendStatus, Definition, LiveClient } from '../api/types';
import { useAdminQuery } from '../hooks/lb';
import { useRole } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import {
  deliveryState,
  liveEndpoints,
  PLATFORM_NAMES,
  pushRequest,
  pushState,
  realtimeRequest,
  realtimeState,
  SEND_KIND_NAMES,
  SEND_KINDS,
  type Delivery,
  type Platform,
  type PushForm,
  type PushResult,
  type PushStatus,
  type RealtimeForm,
  type SendKind,
  type SentState,
  type WebhookTarget,
} from './send';

/** One thing sent from this panel, with what it takes to send it again. */
type Sent = Readonly<{ id: number; kind: SendKind; title: string; to: string; again: () => Promise<Omit<Sent, 'id'>> }> &
  ({ state: SentState } | { deliveryId: string; tries: number });

const SHAPES: Record<SentState['tone'], string> = { healthy: '●', live: '▲', failed: '■' };
const EMPTY_PUSH: PushForm = { platform: 'fcm', token: '', title: '', body: '', data: '', sandbox: true };
const EMPTY_REALTIME: RealtimeForm = { endpoint: '', client: '', event: '', data: '' };
const KEEP = 10;

/** ⌘↵ or Ctrl+↵ sends from anywhere in the form, the text areas included. */
const sendKey = (submit: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return;
  event.preventDefault();
  submit();
};

function SentStatus({ state }: Readonly<{ state: SentState }>) {
  return (
    <span className={`traffic-status ${state.tone}`}>
      <span aria-hidden="true">{SHAPES[state.tone]}</span> {state.text}
    </span>
  );
}

/**
 * Send to app (T4): one panel that sends a push to a device token, a test event to a saved webhook, or a message on an
 * open WebSocket or server-events endpoint. Targets come from the backend: the push providers set up in Settings, the
 * saved webhooks, the live endpoints and who is connected to them. What was sent here lists beside the form with the
 * target's response and Again. Sending needs the editor role.
 */
export function SendToApp({ backend, onSettings }: Readonly<{ backend: BackendStatus; onSettings?: () => void }>) {
  const api = useApi();
  const canSend = atLeast(useRole(), 'editor');
  const id = useId();
  const [kind, setKind] = useState<SendKind>('push');
  const [push, setPush] = useState<PushForm>(EMPTY_PUSH);
  const [hookId, setHookId] = useState('');
  const [live, setLive] = useState<RealtimeForm>(EMPTY_REALTIME);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<readonly Sent[]>([]);
  const next = useRef(0);

  const providers = useAdminQuery<PushStatus>(backend.path, '/push');
  const hooks = useAdminQuery<WebhookTarget[]>(backend.path, '/webhooks');
  const definition = useAdminQuery<Definition>(backend.path, '/definition');
  const waiting = sent.some((item) => 'deliveryId' in item);
  const deliveries = useAdminQuery<Delivery[]>(backend.path, '/webhook-deliveries?limit=50', { enabled: waiting, refetchInterval: 2000 });
  const endpoints = liveEndpoints(definition.data?.endpoints ?? []);
  const endpoint = endpoints.find((item) => item.id === live.endpoint) ?? endpoints[0];
  const clients = useAdminQuery<{ clients: LiveClient[] }>(backend.path, `/realtime/${encodeURIComponent(endpoint?.id ?? '')}/clients`, {
    enabled: kind === 'realtime' && endpoint !== undefined,
    refetchInterval: 2000,
  });
  const ready: Platform[] = (['fcm', 'apns'] as const).filter((platform) => providers.data?.[platform].configured === true);
  const platform = ready.includes(push.platform) ? push.platform : (ready[0] ?? push.platform);
  const savedHooks = hooks.data ?? [];
  const hook = savedHooks.find((item) => item.id === hookId) ?? savedHooks[0];

  const record = (item: Omit<Sent, 'id'>) => {
    next.current += 1;
    const made = { ...item, id: next.current } as Sent;
    setSent((items) => [made, ...items].slice(0, KEEP));
  };

  const sendPush = (form: PushForm): Promise<Omit<Sent, 'id'>> => {
    const prepared = pushRequest(form);
    if (!prepared.ok) return Promise.reject(new Error(prepared.problem));
    const title = form.title.trim() === '' ? 'Silent data push' : form.title;
    const to = `${PLATFORM_NAMES[form.platform]} · ${form.token.trim().slice(-6)}`;
    return adminSend<PushResult>(api, backend.path, 'POST', '/push/send', prepared.body).then(
      (result) => ({ kind: 'push', title, to, state: pushState(result, form.platform), again: () => sendPush(form) }),
      (error: unknown) => ({ kind: 'push', title, to, state: { tone: 'failed', text: errorMessage(error) }, again: () => sendPush(form) }),
    );
  };
  const sendWebhook = (target: WebhookTarget): Promise<Omit<Sent, 'id'>> =>
    adminSend<Delivery>(api, backend.path, 'POST', `/webhooks/${encodeURIComponent(target.id)}/test`).then((delivery) => ({
      kind: 'webhook',
      title: delivery.event,
      to: target.url,
      deliveryId: delivery.id,
      tries: target.retries.max + 1,
      again: () => sendWebhook(target),
    }));
  const sendRealtime = (endpointId: string, path: string, form: RealtimeForm): Promise<Omit<Sent, 'id'>> =>
    adminSend<{ sent: number }>(api, backend.path, 'POST', `/realtime/${encodeURIComponent(endpointId)}/send`, realtimeRequest(form)).then((result) => ({
      kind: 'realtime',
      title: form.event.trim() === '' ? 'message' : form.event.trim(),
      to: form.client === '' ? path : `${path} · ${form.client}`,
      state: realtimeState(result.sent),
      again: () => sendRealtime(endpointId, path, form),
    }));

  const send = useMutation({
    mutationFn: (job: () => Promise<Omit<Sent, 'id'>>) => job(),
    onSuccess: record,
  });
  const submit = () => {
    if (send.isPending || !canSend) return;
    setProblem(null);
    if (kind === 'push') {
      const form = { ...push, platform };
      const prepared = pushRequest(form);
      if (!prepared.ok) {
        setProblem(prepared.problem);
        return;
      }
      send.mutate(() => sendPush(form));
    } else if (kind === 'webhook') {
      if (hook !== undefined) send.mutate(() => sendWebhook(hook));
    } else if (endpoint !== undefined) {
      if (live.data.trim() === '') {
        setProblem('Write the message to send.');
        return;
      }
      send.mutate(() => sendRealtime(endpoint.id, endpoint.path, { ...live, endpoint: endpoint.id }));
    }
  };

  const stateOf = (item: Sent): SentState =>
    'state' in item ? item.state : deliveryState(deliveries.data?.find((delivery) => delivery.id === item.deliveryId), item.tries);
  const settingsLink = (words: string) =>
    onSettings === undefined ? null : (
      <button type="button" className="link" onClick={onSettings}>
        {words}
      </button>
    );
  const blocked = kind === 'push' ? ready.length === 0 : kind === 'webhook' ? hook === undefined : endpoint === undefined;

  return (
    <div className="traffic-send">
      <div className="traffic-head">
        <div>
          <h2>Send to app</h2>
          <p className="traffic-muted">Push notifications, webhooks and realtime messages to what is connected now</p>
        </div>
      </div>
      <div className="traffic-send-body">
        <form
          className="traffic-send-form"
          aria-label={`Send ${SEND_KIND_NAMES[kind].toLowerCase()}`}
          onKeyDown={sendKey(submit)}
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="traffic-seg" role="group" aria-label="Kind">
            {SEND_KINDS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={kind === item}
                onClick={() => {
                  setKind(item);
                  setProblem(null);
                }}
              >
                {SEND_KIND_NAMES[item]}
              </button>
            ))}
          </div>

          {kind === 'push' ? (
            ready.length === 0 ? (
              <p className="traffic-empty">
                {providers.isPending ? 'Reading the push setup…' : 'No push provider is set up. Add FCM or APNs credentials in Settings, under Push and webhooks.'}{' '}
                {providers.isPending ? null : settingsLink('Open Settings')}
              </p>
            ) : (
              <>
                <div className="traffic-send-row">
                  <label className="traffic-field">
                    <span className="traffic-label">Provider</span>
                    <select
                      value={platform}
                      onChange={(event) => {
                        setPush({ ...push, platform: event.target.value === 'apns' ? 'apns' : 'fcm' });
                      }}
                    >
                      {ready.map((item) => (
                        <option key={item} value={item}>
                          {PLATFORM_NAMES[item]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="traffic-field grow">
                    <span className="traffic-label">Device token</span>
                    <input
                      value={push.token}
                      spellCheck={false}
                      autoComplete="off"
                      onChange={(event) => {
                        setPush({ ...push, token: event.target.value });
                      }}
                    />
                  </label>
                </div>
                <label className="traffic-field">
                  <span className="traffic-label">Title</span>
                  <input
                    value={push.title}
                    onChange={(event) => {
                      setPush({ ...push, title: event.target.value });
                    }}
                  />
                </label>
                <label className="traffic-field">
                  <span className="traffic-label">Body</span>
                  <input
                    value={push.body}
                    onChange={(event) => {
                      setPush({ ...push, body: event.target.value });
                    }}
                  />
                </label>
                <label className="traffic-field">
                  <span className="traffic-label">Data (JSON)</span>
                  <textarea
                    className="traffic-code"
                    rows={3}
                    spellCheck={false}
                    placeholder='{ "orderId": "ord_311" }'
                    value={push.data}
                    onChange={(event) => {
                      setPush({ ...push, data: event.target.value });
                    }}
                  />
                </label>
                <p className="traffic-muted">Leave Title and Body empty for a silent data push.</p>
                {platform === 'apns' ? (
                  <label className="traffic-follow">
                    <input
                      type="checkbox"
                      role="switch"
                      className="traffic-switch"
                      checked={push.sandbox}
                      onChange={(event) => {
                        setPush({ ...push, sandbox: event.target.checked });
                      }}
                    />
                    Sandbox (development builds)
                  </label>
                ) : null}
              </>
            )
          ) : null}

          {kind === 'webhook' ? (
            hook === undefined ? (
              <p className="traffic-empty">
                {hooks.isPending ? 'Reading the saved webhooks…' : 'No webhook is saved yet. Add one in Settings, under Push and webhooks.'}{' '}
                {hooks.isPending ? null : settingsLink('Open Settings')}
              </p>
            ) : (
              <>
                <label className="traffic-field">
                  <span className="traffic-label">To</span>
                  <select
                    value={hook.id}
                    onChange={(event) => {
                      setHookId(event.target.value);
                    }}
                  >
                    {savedHooks.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.id} · {item.url}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="traffic-muted">
                  Sends the <code>webhook.test</code> event, signed like every delivery, and retries as this webhook is set to.
                  {hook.enabled ? '' : ' This webhook is turned off for other events.'}
                </p>
              </>
            )
          ) : null}

          {kind === 'realtime' ? (
            endpoint === undefined ? (
              <p className="traffic-empty">{definition.isPending ? 'Reading the endpoints…' : 'This backend has no WebSocket or server-events endpoint. Add one in Mocks.'}</p>
            ) : (
              <>
                <div className="traffic-send-row">
                  <label className="traffic-field grow">
                    <span className="traffic-label">Endpoint</span>
                    <select
                      value={endpoint.id}
                      onChange={(event) => {
                        setLive({ ...live, endpoint: event.target.value, client: '' });
                      }}
                    >
                      {endpoints.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.type === 'sse' ? 'Server events' : 'WebSocket'} · {item.path}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="traffic-field grow">
                    <span className="traffic-label">Send to</span>
                    <select
                      value={live.client}
                      onChange={(event) => {
                        setLive({ ...live, client: event.target.value });
                      }}
                    >
                      <option value="">Everyone connected ({clients.data?.clients.length ?? 0})</option>
                      {(clients.data?.clients ?? []).map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.id}
                          {client.user === undefined ? '' : ` · ${client.user}`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="traffic-field">
                  <span className="traffic-label">Event name (optional)</span>
                  <input
                    value={live.event}
                    onChange={(event) => {
                      setLive({ ...live, event: event.target.value });
                    }}
                  />
                </label>
                <label className="traffic-field">
                  <span className="traffic-label">Message (text or JSON)</span>
                  <textarea
                    className="traffic-code"
                    rows={3}
                    spellCheck={false}
                    value={live.data}
                    onChange={(event) => {
                      setLive({ ...live, data: event.target.value });
                    }}
                  />
                </label>
              </>
            )
          ) : null}

          <ErrorNote error={problem ?? (send.error === null ? null : errorMessage(send.error))} />
          {canSend ? (
            blocked ? null : (
              <div className="traffic-send-row">
                <button type="submit" className="primary" disabled={send.isPending}>
                  {kind === 'push' ? 'Send push' : kind === 'webhook' ? 'Send test event' : 'Send message'}
                  <kbd aria-hidden="true">⌘↵</kbd>
                </button>
              </div>
            )
          ) : (
            <p className="traffic-muted">Sending needs the editor role on this backend.</p>
          )}
        </form>

        <section className="traffic-sent" aria-labelledby={`${id}-sent`}>
          <h3 id={`${id}-sent`} className="traffic-label">
            Sent from here
          </h3>
          {sent.length === 0 ? (
            <p className="traffic-muted">Nothing sent yet. What you send lists here with the response from the target.</p>
          ) : (
            <ul aria-label="Sent">
              {sent.map((item) => (
                <li key={item.id} className="traffic-sent-row">
                  <span className="traffic-chip">{SEND_KIND_NAMES[item.kind]}</span>
                  <div className="traffic-sent-text">
                    <div className="traffic-sent-title">{item.title}</div>
                    <div className="traffic-muted">
                      {item.to} · <SentStatus state={stateOf(item)} />
                    </div>
                  </div>
                  {canSend ? (
                    <button
                      type="button"
                      className="signal-quiet"
                      aria-label={`Send ${item.title} again`}
                      disabled={send.isPending}
                      onClick={() => {
                        setProblem(null);
                        send.mutate(item.again);
                      }}
                    >
                      Again
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
