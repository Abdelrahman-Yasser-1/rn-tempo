import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { ConfirmDialog } from '../components';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';

import { SettingRow } from './parts';
import { Checkbox } from '../ui/controls';

/** What `GET /push` reads: whether each provider is set up and its ids, never a credential, and the last test sends. */
interface PushView {
  fcm: { configured: boolean; projectId?: string };
  apns: { configured: boolean; keyId?: string; teamId?: string; bundleId?: string };
  history: { id: number; at: string; platform: string; token: string; status: number; ok: boolean; reason: string | null }[];
}
interface SendResult {
  ok: boolean;
  status: number;
  reason?: string;
}
type Platform = 'apns' | 'fcm';

const NO_APNS = { key: '', keyId: '', teamId: '', bundleId: '' };
const NAMES: Record<Platform, string> = { apns: 'APNs key', fcm: 'FCM service account' };

/**
 * The push keys (APNs and FCM), a test push and the push history (S5). A key is a secret kept in `.data/secrets.json`,
 * never in `backend.json`, so it is saved or removed at once with its own button and never shown again: the page shows
 * only that it is set, with its key, team and bundle ids or its Firebase project. Removing one asks first.
 */
export function PushRows({ backend }: { backend: BackendStatus }) {
  const api = useApi();
  const refresh = useRefresh(backend.path);
  const push = useAdminQuery<PushView>(backend.path, '/push');
  const [editing, setEditing] = useState<Platform | null>(null);
  const [account, setAccount] = useState('');
  const [apns, setApns] = useState(NO_APNS);
  const [removing, setRemoving] = useState<Platform | null>(null);
  const close = () => {
    setEditing(null);
    setAccount('');
    setApns(NO_APNS);
  };
  const upload = useMutation({
    mutationFn: (platform: Platform) => adminSend(api, backend.path, 'PUT', `/push/${platform}`, platform === 'fcm' ? { serviceAccount: account } : apns),
    onSuccess: async () => {
      close();
      await refresh();
    },
  });
  const remove = useMutation({ mutationFn: (platform: Platform) => adminSend(api, backend.path, 'DELETE', `/push/${platform}`), onSuccess: refresh });
  const status = push.data;
  const open = (platform: Platform) => {
    close();
    upload.reset();
    setEditing(platform);
  };

  return (
    <>
      {push.isError ? <ErrorNote error={push.error} /> : null}
      <SettingRow label="APNs" help="For iOS simulators and phones. The .p8 key stays in .data/secrets.json and is never shown again.">
        <div className="settings-inline">
          <span className={status?.apns.configured === true ? 'settings-key' : 'settings-note'} role="status" aria-label="APNs status">
            {status === undefined ? 'Checking…' : status.apns.configured ? `Key ${status.apns.keyId ?? ''} · team ${status.apns.teamId ?? ''} · ${status.apns.bundleId ?? ''}` : 'Not set: push to iOS is off.'}
          </span>
          <button type="button" onClick={() => { open('apns'); }}>
            {status?.apns.configured === true ? 'Replace APNs key…' : 'Add APNs key…'}
          </button>
          {status?.apns.configured === true ? (
            <button type="button" className="ghost" onClick={() => { setRemoving('apns'); }}>
              Remove APNs key…
            </button>
          ) : null}
        </div>
        {editing === 'apns' ? (
          <form className="settings-subform" aria-label="APNs key" onSubmit={(event) => { event.preventDefault(); upload.mutate('apns'); }}>
            <label className="settings-field">
              .p8 key
              <textarea rows={3} spellCheck={false} value={apns.key} onChange={(event) => { setApns({ ...apns, key: event.target.value }); }} />
            </label>
            <div className="settings-inline">
              <label className="settings-field">
                Key id
                <input value={apns.keyId} onChange={(event) => { setApns({ ...apns, keyId: event.target.value }); }} />
              </label>
              <label className="settings-field">
                Team id
                <input value={apns.teamId} onChange={(event) => { setApns({ ...apns, teamId: event.target.value }); }} />
              </label>
              <label className="settings-field">
                Bundle id
                <input value={apns.bundleId} onChange={(event) => { setApns({ ...apns, bundleId: event.target.value }); }} />
              </label>
            </div>
            <div className="settings-inline">
              <button type="submit" className="primary" disabled={apns.key.trim() === '' || upload.isPending}>
                Save APNs key
              </button>
              <button type="button" className="ghost" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </SettingRow>
      <SettingRow label="Firebase Cloud Messaging" help="For Android, and iOS through Firebase. The service account stays in .data/secrets.json and is never shown again.">
        <div className="settings-inline">
          <span className={status?.fcm.configured === true ? 'settings-key' : 'settings-note'} role="status" aria-label="FCM status">
            {status === undefined ? 'Checking…' : status.fcm.configured ? `Project ${status.fcm.projectId ?? ''}` : 'Not set: push to Android is off.'}
          </span>
          <button type="button" onClick={() => { open('fcm'); }}>
            {status?.fcm.configured === true ? 'Replace service account…' : 'Add service account…'}
          </button>
          {status?.fcm.configured === true ? (
            <button type="button" className="ghost" onClick={() => { setRemoving('fcm'); }}>
              Remove service account…
            </button>
          ) : null}
        </div>
        {editing === 'fcm' ? (
          <form className="settings-subform" aria-label="FCM service account" onSubmit={(event) => { event.preventDefault(); upload.mutate('fcm'); }}>
            <label className="settings-field">
              Service account JSON
              <textarea rows={4} spellCheck={false} value={account} onChange={(event) => { setAccount(event.target.value); }} />
            </label>
            <div className="settings-inline">
              <button type="submit" className="primary" disabled={account.trim() === '' || upload.isPending}>
                Save service account
              </button>
              <button type="button" className="ghost" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </SettingRow>
      {upload.error === null && remove.error === null ? null : <ErrorNote error={errorMessage(upload.error ?? remove.error)} />}
      <TestPushRow backend={backend} />
      <SettingRow label="Push history" help="The last test pushes. A provider that accepted one has not always delivered it to the device.">
        {status === undefined || status.history.length === 0 ? (
          <p className="settings-note">No test push sent yet.</p>
        ) : (
          <table className="settings-table" aria-label="Push history">
            <thead>
              <tr>
                <th>Time</th>
                <th>Platform</th>
                <th>Device token</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {status.history.map((row) => (
                <tr key={row.id}>
                  <td>{new Date(row.at).toLocaleTimeString()}</td>
                  <td>{row.platform === 'apns' ? 'APNs' : 'FCM'}</td>
                  <td>
                    <code>{row.token}</code>
                  </td>
                  <td className={row.ok ? 'pass' : 'fail'}>{row.ok ? 'accepted' : `${String(row.status)} ${row.reason ?? ''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SettingRow>
      <ConfirmDialog
        open={removing !== null}
        title={`Remove the ${removing === null ? '' : NAMES[removing]}?`}
        description={`Push ${removing === 'fcm' ? 'through Firebase' : 'to iOS'} stops until you add it again. The file it came from is not touched.`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setRemoving(null); }}
        onConfirm={() => {
          if (removing !== null) remove.mutate(removing);
          setRemoving(null);
        }}
      />
    </>
  );
}

/** One test push to a real device token, with the provider's response. */
function TestPushRow({ backend }: { backend: BackendStatus }) {
  const api = useApi();
  const refresh = useRefresh(backend.path);
  const [send, setSend] = useState({ platform: 'fcm' as Platform, token: '', title: '', body: '', data: '', sandbox: true });
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const test = useMutation({
    mutationFn: async () => {
      let data: unknown;
      if (send.data.trim() !== '') {
        try {
          data = JSON.parse(send.data);
        } catch {
          data = null;
        }
        if (typeof data !== 'object' || data === null || Array.isArray(data)) {
          setProblem('Data must be a JSON object.');
          return;
        }
      }
      setProblem(null);
      setResult(
        await adminSend<SendResult>(api, backend.path, 'POST', '/push/send', {
          platform: send.platform,
          token: send.token.trim(),
          ...(send.title === '' ? {} : { title: send.title }),
          ...(send.body === '' ? {} : { body: send.body }),
          ...(data === undefined ? {} : { data }),
          ...(send.platform === 'apns' ? { sandbox: send.sandbox } : {}),
        }),
      );
    },
    onSuccess: refresh,
  });
  return (
    <SettingRow label="Send a test push" help="To a device token from your app. Leave the title and body empty for a silent data push.">
      <form className="settings-subform" aria-label="Send a test push" onSubmit={(event) => { event.preventDefault(); test.mutate(); }}>
        <div className="settings-inline">
          <label className="settings-field">
            Platform
            <select value={send.platform} onChange={(event) => { setSend({ ...send, platform: event.target.value === 'apns' ? 'apns' : 'fcm' }); }}>
              <option value="fcm">FCM</option>
              <option value="apns">APNs</option>
            </select>
          </label>
          <label className="settings-field settings-grow">
            Device token
            <input value={send.token} onChange={(event) => { setSend({ ...send, token: event.target.value }); }} />
          </label>
        </div>
        <div className="settings-inline">
          <label className="settings-field settings-grow">
            Title
            <input value={send.title} onChange={(event) => { setSend({ ...send, title: event.target.value }); }} />
          </label>
          <label className="settings-field settings-grow">
            Body
            <input value={send.body} onChange={(event) => { setSend({ ...send, body: event.target.value }); }} />
          </label>
        </div>
        <label className="settings-field">
          Data (JSON)
          <textarea rows={2} spellCheck={false} value={send.data} onChange={(event) => { setSend({ ...send, data: event.target.value }); }} />
        </label>
        {send.platform === 'apns' ? (
          <label className="settings-inline">
            <Checkbox checked={send.sandbox} onChange={(event) => { setSend({ ...send, sandbox: event.target.checked }); }} />
            Sandbox (development builds)
          </label>
        ) : null}
        <div>
          <button type="submit" disabled={send.token.trim() === '' || test.isPending}>
            Send test push
          </button>
        </div>
      </form>
      {problem === null ? null : <p className="settings-problem">{problem}</p>}
      {test.error === null ? null : <ErrorNote error={errorMessage(test.error)} />}
      {result === null ? null : (
        <p className={result.ok ? 'settings-note pass' : 'settings-note fail'} role="status" aria-label="Push result">
          {result.ok ? 'Accepted by the provider' : 'Refused'}: status {result.status}
          {result.reason === undefined ? '' : `, ${result.reason}`}
        </p>
      )}
    </SettingRow>
  );
}
