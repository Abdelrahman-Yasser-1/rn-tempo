import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { EndpointDef } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { formatBytes } from '../lib/format';
import { JsonEditor } from '../ui/JsonEditor';
import { capturedBody, captureReply } from './kinds';
import { statusTone } from './routes';
import { Checkbox } from '../ui/controls';

interface Captured {
  id: number;
  endpointId: string;
  at: string;
  method: string;
  path: string;
  size: number;
  status: number;
}
interface CapturedDetail extends Captured {
  query: string;
  headers: Record<string, string>;
  body: string;
  encoding: 'utf8' | 'base64';
  curl: string;
}

const clock = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const requestsWord = (count: number): string => `${String(count)} captured ${count === 1 ? 'request' : 'requests'}`;

/** One captured request: its headers (credentials already hidden), the body pretty or raw, Copy as cURL and Replay. */
function CapturedRequest({ backend, detail, onClose }: { backend: string; detail: CapturedDetail; onClose: () => void }) {
  const api = useApi();
  const { addToast } = useToast();
  const [raw, setRaw] = useState(false);
  const [target, setTarget] = useState('');
  const [replied, setReplied] = useState<string | null>(null);
  const replay = useMutation({
    mutationFn: () => adminSend<{ status: number; body: string }>(api, backend, 'POST', `/inbox/${String(detail.id)}/replay`, { url: target.trim() }),
    onSuccess: (result) => {
      setReplied(`The receiver responded ${String(result.status)}.`);
    },
  });
  const body = capturedBody(detail);
  const headers = Object.entries(detail.headers);
  const copy = () => {
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(detail.curl))
      .then(() => {
        addToast({ message: 'Copied the cURL command.' });
      })
      .catch((failure: unknown) => {
        addToast({ message: errorMessage(failure), tone: 'error' });
      });
  };
  return (
    <section className="mocks-try-col mocks-captured" aria-label="Captured request">
      <div className="mocks-try-line">
        <h3 className="mocks-captured-title">
          <span className="mocks-method">{detail.method}</span>{' '}
          <span className="mocks-mono">
            {detail.path}
            {detail.query === '' ? '' : `?${detail.query}`}
          </span>
        </h3>
        <span className="mocks-try-actions">
          <button type="button" className="ghost" onClick={copy}>
            Copy as cURL
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            Close
          </button>
        </span>
      </div>
      <p className="mocks-muted">
        {clock(detail.at)} · {formatBytes(detail.size)} · responded {detail.status}
      </p>
      <h4 className="mocks-label">Headers · {headers.length}</h4>
      <table className="mocks-table" aria-label="Captured headers">
        <tbody>
          {headers.map(([name, value]) => (
            <tr key={name}>
              <td className="k">{name}</td>
              <td className="v">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mocks-row-line">
        <h4 className="mocks-label">Body</h4>
        {detail.size === 0 || !body.json ? null : (
          <label className="mocks-muted">
            <Checkbox
              checked={raw}
              onChange={(event) => {
                setRaw(event.target.checked);
              }}
            />{' '}
            Raw
          </label>
        )}
      </div>
      {detail.size === 0 ? (
        <p className="mocks-muted">No body.</p>
      ) : raw || !body.json ? (
        <pre className="mocks-preview mocks-try-body" aria-label="Raw body">
          {detail.encoding === 'base64' ? `base64: ${detail.body}` : detail.body}
        </pre>
      ) : (
        <div className="mocks-editor">
          <JsonEditor label="Captured body" value={body.text} onChange={() => undefined} readOnly height={200} />
        </div>
      )}
      <h4 className="mocks-label">Replay</h4>
      <form
        className="mocks-try-line"
        aria-label="Replay"
        onSubmit={(event) => {
          event.preventDefault();
          setReplied(null);
          replay.mutate();
        }}
      >
        <label className="mocks-field grow">
          <span className="mocks-muted">Send it to</span>
          <input
            value={target}
            spellCheck={false}
            placeholder="http://localhost:3000/hook"
            onChange={(event) => {
              setTarget(event.target.value);
            }}
          />
        </label>
        <button type="submit" disabled={target.trim() === '' || replay.isPending}>
          {replay.isPending ? 'Replaying…' : 'Replay'}
        </button>
      </form>
      {replay.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(replay.error)}</p>}
      {replied === null ? null : (
        <p className="mocks-muted" role="status">
          {replied}
        </p>
      )}
    </section>
  );
}

export interface CaptureViewProps {
  backend: string;
  endpoint: EndpointDef;
  /** The route's address, which a service such as Stripe or GitHub is given. */
  url: string;
  canWrite: boolean;
}

/**
 * A capture route (E7, the engine's `inbox` type): every request a service sends to its address is kept and gets a
 * fixed response. Anyone who can read sees the list; opening a request (its headers and body), replaying it and
 * clearing the list need the editor role. Clearing asks first, since the requests cannot be brought back.
 */
export function CaptureView({ backend, endpoint, url, canWrite }: CaptureViewProps) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const { addToast } = useToast();
  const list = useAdminQuery<{ entries: Captured[] }>(backend, `/inbox?endpoint=${encodeURIComponent(endpoint.id)}`, { refetchInterval: 2000 });
  const [open, setOpen] = useState<CapturedDetail | null>(null);
  const [clearing, setClearing] = useState(false);
  const show = useMutation({
    mutationFn: (id: number) => adminGet<CapturedDetail>(api, backend, `/inbox/${String(id)}`),
    onSuccess: setOpen,
  });
  const clear = useMutation({
    mutationFn: () => adminSend<{ deleted: number }>(api, backend, 'DELETE', `/inbox?endpoint=${encodeURIComponent(endpoint.id)}`),
    onSuccess: async (result) => {
      setOpen(null);
      addToast({ message: `Cleared ${requestsWord(result.deleted)}.` });
      await refresh();
    },
    onError: (failure) => {
      addToast({ message: errorMessage(failure), tone: 'error' });
    },
  });
  const entries = list.data?.entries ?? [];
  const reply = captureReply(endpoint);
  const copyAddress = () => {
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(url))
      .then(() => {
        addToast({ message: 'Copied the address.' });
      })
      .catch((failure: unknown) => {
        addToast({ message: errorMessage(failure), tone: 'error' });
      });
  };

  return (
    <div className="mocks-view">
      <p className="mocks-muted" role="status">
        {requestsWord(entries.length)} · responds {reply.status}
      </p>
      <div className="mocks-try-line">
        <label className="mocks-field grow">
          <span className="mocks-muted">Give this address to a service such as Stripe or GitHub. Every request it sends is kept here.</span>
          <input readOnly value={url} aria-label="Capture address" className="mocks-mono" />
        </label>
        <button type="button" onClick={copyAddress}>
          Copy address
        </button>
      </div>
      <p className="mocks-muted">
        Each one gets a {reply.status} response with <span className="mocks-mono">{JSON.stringify(reply.body)}</span>. Credentials in headers are hidden before
        they are kept.
      </p>
      {list.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(list.error)}</p>}
      {show.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(show.error)}</p>}
      <div className="mocks-row-line">
        <h3 className="mocks-label">Captured requests</h3>
        {canWrite ? (
          <button
            type="button"
            className="mocks-link"
            disabled={entries.length === 0 || clear.isPending}
            onClick={() => {
              setClearing(true);
            }}
          >
            Clear
          </button>
        ) : null}
      </div>
      {entries.length === 0 ? (
        <p className="mocks-muted">Nothing was captured yet.</p>
      ) : (
        <table className="mocks-table" aria-label="Captured requests">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Method</th>
              <th scope="col">Path</th>
              <th scope="col">Size</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="signal-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...entries].reverse().map((entry) => (
              <tr key={entry.id} aria-current={open?.id === entry.id ? 'true' : undefined}>
                <td className="v">{clock(entry.at)}</td>
                <td className="v">{entry.method}</td>
                <td className="k">{entry.path}</td>
                <td className="v">{formatBytes(entry.size)}</td>
                <td>
                  <span className={`mocks-status ${statusTone(entry.status)}`}>{entry.status}</span>
                </td>
                <td>
                  {canWrite ? (
                    <button
                      type="button"
                      className="mocks-link"
                      aria-label={`Open ${entry.method} ${entry.path} #${String(entry.id)}`}
                      onClick={() => {
                        show.mutate(entry.id);
                      }}
                    >
                      Open
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!canWrite && entries.length > 0 ? <p className="mocks-muted">Opening a captured request needs the editor role, since its body is kept as sent.</p> : null}
      {open === null ? null : (
        <CapturedRequest
          key={open.id}
          backend={backend}
          detail={open}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
      <ConfirmDialog
        open={clearing}
        title={`Clear ${requestsWord(entries.length)}?`}
        description={`Every request ${endpoint.path} captured is removed. This cannot be undone.`}
        confirmLabel="Clear"
        cancelLabel="Cancel"
        danger
        onCancel={() => {
          setClearing(false);
        }}
        onConfirm={() => {
          setClearing(false);
          clear.mutate();
        }}
      />
    </div>
  );
}
