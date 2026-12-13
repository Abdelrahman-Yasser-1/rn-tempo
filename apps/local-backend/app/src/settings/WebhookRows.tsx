import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus, Definition } from '../api/types';
import { ConfirmDialog, StatusChip } from '../components';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useMe } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { endpointUrl } from '../mocks/routes';
import { CopyButton } from '../ui/CopyButton';
import { ErrorNote } from '../ui/bits';

import { SettingRow, Switch } from './parts';
import { NEW_WEBHOOK, retriesText, webhookBody, webhookFormFrom, type WebhookForm, type WebhookView } from './push';

interface DeliveryView {
  id: string;
  webhookId: string;
  event: string;
  status: 'pending' | 'success' | 'failed' | 'captured';
  attempt: number;
  nextAt?: string | null;
  attempts: { n: number; ms: number; code?: number; error?: string }[];
}
type Action = { kind: 'test' | 'rotate' | 'delete' | 'redeliver'; id: string };

const STATUS_TONE: Record<DeliveryView['status'], 'ok' | 'bad' | 'warn' | 'neutral'> = { success: 'ok', failed: 'bad', pending: 'warn', captured: 'neutral' };
const STATUS_ICON: Record<DeliveryView['status'], string> = { success: '●', failed: '✕', pending: '…', captured: '○' };
const attemptText = (attempt: DeliveryView['attempts'][number]): string => (attempt.code === undefined ? (attempt.error ?? 'no response') : String(attempt.code));

/**
 * Webhook targets and their deliveries (S5). A target is saved, changed, tested or deleted at once with its own button,
 * not through the save bar: the engine hands out a target's signing secret only from these routes (when it is made, when
 * its address changes, or when it is rotated), and shows it once. Deleting a target or rotating its secret asks first.
 */
export function WebhookRows({ backend }: { backend: BackendStatus }) {
  const api = useApi();
  const refresh = useRefresh(backend.path);
  const hooks = useAdminQuery<WebhookView[]>(backend.path, '/webhooks');
  const deliveries = useAdminQuery<DeliveryView[]>(backend.path, '/webhook-deliveries?limit=20', { refetchInterval: 3000 });
  const [form, setForm] = useState<WebhookForm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ id: string; value: string; why: string } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'rotate' | 'delete'; id: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (value: WebhookForm) => {
      const parsed = webhookBody(value);
      if (!parsed.ok) {
        setProblem(parsed.problem);
        return false;
      }
      setProblem(null);
      const id = String(parsed.body.id);
      if (value.editing === null) {
        const made = await adminSend<{ secret: string }>(api, backend.path, 'POST', '/webhooks', parsed.body);
        setSecret({ id, value: made.secret, why: 'Copy it now and give it to the receiver. It is not shown again.' });
      } else {
        const changed = await adminSend<{ secret?: string }>(api, backend.path, 'PUT', `/webhooks/${encodeURIComponent(value.editing)}`, parsed.body);
        if (typeof changed.secret === 'string') setSecret({ id, value: changed.secret, why: 'The address or body changed, so the old secret stopped working. Copy the new one now.' });
      }
      return true;
    },
    onSuccess: async (saved) => {
      if (!saved) return;
      setForm(null);
      await refresh();
    },
  });
  const act = useMutation({
    mutationFn: async (action: Action) => {
      const id = encodeURIComponent(action.id);
      setDone(null);
      if (action.kind === 'rotate') {
        const made = await adminSend<{ secret: string }>(api, backend.path, 'POST', `/webhooks/${id}/rotate-secret`);
        setSecret({ id: action.id, value: made.secret, why: 'The old secret stopped working. Copy the new one now.' });
      } else if (action.kind === 'test') {
        await adminSend(api, backend.path, 'POST', `/webhooks/${id}/test`);
        setDone(`Sent a webhook.test event to ${action.id}. It shows under Deliveries.`);
      } else if (action.kind === 'redeliver') {
        await adminSend(api, backend.path, 'POST', `/webhook-deliveries/${id}/redeliver`);
        setDone(`Sending ${action.id} again.`);
      } else {
        await adminSend(api, backend.path, 'DELETE', `/webhooks/${id}`);
        setDone(`Deleted ${action.id}.`);
        setSecret((current) => (current?.id === action.id ? null : current));
      }
    },
    onSettled: refresh,
  });
  const edit = useMutation({
    mutationFn: async (id: string) => {
      setProblem(null);
      setForm(webhookFormFrom(await adminGet<WebhookView>(api, backend.path, `/webhooks/${encodeURIComponent(id)}/full`)));
    },
  });
  const set = (patch: Partial<WebhookForm>) => {
    setForm((current) => (current === null ? current : { ...current, ...patch }));
  };
  const list = hooks.data ?? [];

  return (
    <>
      <SettingRow label="Webhook targets" help="Where events are sent: changes to records (products.created, products.*) and events your handlers emit. Each target saves at once, since its signing secret is shown only then.">
        {secret === null ? null : (
          <div className="settings-callout" data-tone="warn" role="status" aria-label="New signing secret">
            <strong>Signing secret of {secret.id}</strong>
            <p>{secret.why}</p>
            <code className="settings-secret">{secret.value}</code>
            <CopyButton text={secret.value} label="Copy signing secret" />
            <button type="button" onClick={() => { setSecret(null); }}>
              Done
            </button>
          </div>
        )}
        {hooks.isError ? <ErrorNote error={hooks.error} /> : null}
        {hooks.data !== undefined && list.length === 0 ? <p className="settings-note">No targets yet. Add one to send events to your server.</p> : null}
        {list.length === 0 ? null : (
          <table className="settings-table" aria-label="Webhook targets">
            <thead>
              <tr>
                <th>Target</th>
                <th>Events</th>
                <th>Retries</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((hook) => (
                <tr key={hook.id}>
                  <td>
                    <strong>{hook.id}</strong> {hook.enabled ? null : <StatusChip tone="neutral" icon="○" text="off" />}
                    <br />
                    <code>{hook.url}</code>
                    <br />
                    <span className="settings-unit">{hook.secretConfigured ? 'signed · secret set' : 'signed · secret made on the first send'}</span>
                  </td>
                  <td>{hook.events.join(', ')}</td>
                  <td>{retriesText(hook.retries)}</td>
                  <td>
                    <div className="settings-actions">
                      <button type="button" disabled={act.isPending} onClick={() => { act.mutate({ kind: 'test', id: hook.id }); }}>
                        Send test to {hook.id}
                      </button>
                      <button type="button" disabled={edit.isPending} onClick={() => { edit.mutate(hook.id); }}>
                        Edit {hook.id}
                      </button>
                      <button type="button" onClick={() => { setConfirm({ kind: 'rotate', id: hook.id }); }}>
                        Rotate the secret of {hook.id}…
                      </button>
                      <button type="button" className="ghost" onClick={() => { setConfirm({ kind: 'delete', id: hook.id }); }}>
                        Delete {hook.id}…
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="settings-note">
          Each call is signed: <code>X-Tempo-Signature: t=&lt;unix&gt;,v1=&lt;HMAC-SHA256 of &quot;t.body&quot;&gt;</code>, with <code>X-Tempo-Event</code> and <code>X-Tempo-Delivery</code>.
        </p>
        {done === null ? null : (
          <p className="settings-note pass" role="status">
            {done}
          </p>
        )}
        {act.error === null && edit.error === null ? null : <ErrorNote error={errorMessage(act.error ?? edit.error)} />}
        {form === null ? (
          <div>
            <button type="button" onClick={() => { setProblem(null); save.reset(); setForm(NEW_WEBHOOK); }}>
              Add target
            </button>
          </div>
        ) : (
          <WebhookEditor form={form} set={set} problem={problem ?? (save.error === null ? null : errorMessage(save.error))} pending={save.isPending} onSave={() => { save.mutate(form); }} onCancel={() => { setForm(null); setProblem(null); }} />
        )}
      </SettingRow>
      <SettingRow label="Deliveries" help="The last 20, newest first. A failed attempt is tried again after the target's wait, which doubles each time. In test mode deliveries are captured, not sent.">
        {deliveries.data === undefined || deliveries.data.length === 0 ? (
          <p className="settings-note">Nothing was sent yet.</p>
        ) : (
          <table className="settings-table" aria-label="Deliveries">
            <thead>
              <tr>
                <th>Target</th>
                <th>Event</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {deliveries.data.map((delivery) => (
                <tr key={delivery.id}>
                  <td>{delivery.webhookId}</td>
                  <td>{delivery.event}</td>
                  <td>
                    <StatusChip tone={STATUS_TONE[delivery.status]} icon={STATUS_ICON[delivery.status]} text={delivery.status} />
                  </td>
                  <td>
                    {delivery.attempts.length === 0 ? '—' : delivery.attempts.map(attemptText).join(', ')}
                    {delivery.status === 'pending' && typeof delivery.nextAt === 'string' ? <span className="settings-unit"> · next try {new Date(delivery.nextAt).toLocaleTimeString()}</span> : null}
                  </td>
                  <td>
                    <button type="button" disabled={act.isPending} onClick={() => { act.mutate({ kind: 'redeliver', id: delivery.id }); }}>
                      Redeliver {delivery.id}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SettingRow>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.kind === 'delete' ? `Delete the target ${confirm.id}?` : `Make a new secret for ${confirm?.id ?? ''}?`}
        description={confirm?.kind === 'delete' ? 'Events stop going to it, and its signing secret is removed. A target made again gets a new secret.' : 'The old secret stops working at once. Put the new one in the receiver.'}
        confirmLabel={confirm?.kind === 'delete' ? 'Delete target' : 'Make a new secret'}
        cancelLabel="Cancel"
        danger={confirm?.kind === 'delete'}
        onCancel={() => { setConfirm(null); }}
        onConfirm={() => {
          if (confirm !== null) act.mutate(confirm);
          setConfirm(null);
        }}
      />
    </>
  );
}

/** The form of one target: new, or a saved one read in full (its address and headers as written). */
function WebhookEditor({ form, set, problem, pending, onSave, onCancel }: { form: WebhookForm; set: (patch: Partial<WebhookForm>) => void; problem: string | null; pending: boolean; onSave: () => void; onCancel: () => void }) {
  return (
    <form className="settings-subform" aria-label={form.editing === null ? 'New target' : `Edit ${form.editing}`} onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <div className="settings-inline">
        <label className="settings-field">
          Id
          <input value={form.id} disabled={form.editing !== null} onChange={(event) => { set({ id: event.target.value }); }} />
        </label>
        <label className="settings-field settings-grow">
          URL
          <input value={form.url} placeholder="http://localhost:3000/hooks" onChange={(event) => { set({ url: event.target.value }); }} />
        </label>
      </div>
      <label className="settings-field">
        Events, comma separated
        <input value={form.events} onChange={(event) => { set({ events: event.target.value }); }} />
      </label>
      <div className="settings-inline">
        <label className="settings-field">
          Retries
          <input className="settings-number" inputMode="numeric" value={form.retries} onChange={(event) => { set({ retries: event.target.value }); }} />
        </label>
        <label className="settings-field">
          First retry after (ms)
          <input className="settings-number" inputMode="numeric" value={form.firstRetryMs} onChange={(event) => { set({ firstRetryMs: event.target.value }); }} />
        </label>
        <label className="settings-field">
          Wait before sending (ms)
          <input className="settings-number" inputMode="numeric" value={form.delayMs} onChange={(event) => { set({ delayMs: event.target.value }); }} />
        </label>
        <label className="settings-inline">
          <Switch checked={form.enabled} onChange={(enabled) => { set({ enabled }); }} />
          Send events
        </label>
      </div>
      <label className="settings-field">
        Extra headers, one Name: value per line
        <textarea rows={2} spellCheck={false} value={form.headers} onChange={(event) => { set({ headers: event.target.value }); }} />
      </label>
      {problem === null ? null : (
        <p className="settings-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="settings-inline">
        <button type="submit" className="primary" disabled={pending}>
          Save target
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * The capture inbox (S5): the addresses of this backend's inbox endpoints, which keep every request a third party such as
 * Stripe or GitHub sends. An inbox is an endpoint of `backend.json`; this page shows where it is and doesn't add one.
 */
export function CaptureInboxRow({ backend, definition }: { backend: BackendStatus; definition: Definition }) {
  const api = useApi();
  const me = useMe();
  const inboxes = ((definition.endpoints ?? []) as unknown as { id: string; type: string; path: string }[]).filter((endpoint) => endpoint.type === 'inbox');
  const origin = api.team !== null ? `${me.data?.publicOrigin ?? window.location.origin}/b/${backend.path}` : `${backend.scheme ?? 'http'}://localhost:${String(backend.port ?? definition.port ?? 8443)}`;
  return (
    <SettingRow label="Capture inbox" help="Give this address to Stripe, GitHub and others. Every request sent to it is kept, with its headers and body.">
      {inboxes.length === 0 ? (
        <p className="settings-note">No capture inbox yet. It is an endpoint of type inbox in backend.json.</p>
      ) : (
        inboxes.map((inbox) => {
          const url = endpointUrl(origin, definition, inbox.path);
          return (
            <div key={inbox.id} className="settings-inline">
              <input className="settings-origin" readOnly value={url} aria-label={`Address of ${inbox.id}`} />
              <CopyButton text={url} label="Copy" />
            </div>
          );
        })
      )}
    </SettingRow>
  );
}
