import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { EndpointDef, LiveClient, LiveLine } from '../api/types';
import { shortcutLabel } from '../commands/registry';
import { matchesShortcut } from '../commands/useShortcuts';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { clientName, connectedFor, lineRoute, liveAddress, messageText, messageValue, type EndpointKind, type MessageFormat } from './kinds';

const SEND = { key: 'Enter' } as const;
/** How often the clients and the messages are read again, in milliseconds. */
const EVERY = 2000;

const clock = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const clientsWord = (count: number): string => `${String(count)} ${count === 1 ? 'client' : 'clients'}`;

/** The time now, moved on every few seconds, for how long each client has been connected. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, EVERY);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

/** The clients connected to a live route and its latest messages, read every two seconds. */
export function useLive(backend: string, endpoint: EndpointDef) {
  const base = `/realtime/${encodeURIComponent(endpoint.id)}`;
  const clients = useAdminQuery<{ clients: LiveClient[] }>(backend, `${base}/clients`, { refetchInterval: EVERY });
  const messages = useAdminQuery<{ messages: LiveLine[] }>(backend, `${base}/messages`, { refetchInterval: EVERY });
  const error = clients.error ?? messages.error;
  return { base, clients: clients.data?.clients ?? [], messages: messages.data?.messages ?? [], error: error === null ? null : errorMessage(error) };
}

/** The status line of a live route: who is connected and how many messages the engine keeps. */
export const liveSummary = (clients: number, messages: number): string =>
  `${clientsWord(clients)} connected · ${String(messages)} recent ${messages === 1 ? 'message' : 'messages'}`;

/**
 * The connected clients: who (the app user, else the id), how long, the address as a short hash and the messages each
 * way. An editor can disconnect one, after a confirm, since a dropped connection cannot be put back.
 */
export function LiveClients({
  backend,
  base,
  clients,
  address,
  canWrite,
}: {
  backend: string;
  base: string;
  clients: readonly LiveClient[];
  address: string;
  canWrite: boolean;
}) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const { addToast } = useToast();
  const [leaving, setLeaving] = useState<LiveClient | null>(null);
  const drop = useMutation({
    mutationFn: (client: LiveClient) => adminSend(api, backend, 'DELETE', `${base}/clients/${encodeURIComponent(client.id)}`),
    onSuccess: async (_value, client) => {
      addToast({ message: `Disconnected ${clientName(client)}.` });
      await refresh();
    },
    onError: (failure) => {
      addToast({ message: errorMessage(failure), tone: 'error' });
    },
  });
  const now = useNow();
  return (
    <>
      <h3 className="mocks-label">Connected clients · {clients.length}</h3>
      {clients.length === 0 ? (
        <p className="mocks-muted">
          Nobody is connected. Open <span className="mocks-mono">{address}</span> from your app and it shows up here.
        </p>
      ) : (
        <ul className="mocks-clients" aria-label="Connected clients">
          {clients.map((client) => (
            <li key={client.id} className="mocks-client">
              <span className="mocks-dot" aria-hidden="true" />
              <span className="mocks-client-name">
                <span>{clientName(client)}</span>
                <span className="mocks-muted mocks-mono">
                  {client.user === undefined ? '' : `${client.id} · `}#{client.ipHash} · {client.messagesIn} in · {client.messagesOut} out
                  {client.protocol === undefined ? '' : ` · ${client.protocol}`}
                </span>
              </span>
              <span className="mocks-muted mocks-mono" title={`Connected at ${clock(client.connectedAt)}`}>
                {connectedFor(client.connectedAt, now)}
              </span>
              {canWrite ? (
                <button
                  type="button"
                  className="mocks-link"
                  aria-label={`Disconnect ${clientName(client)}`}
                  onClick={() => {
                    setLeaving(client);
                  }}
                >
                  Disconnect
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={leaving !== null}
        title={`Disconnect ${leaving === null ? '' : clientName(leaving)}?`}
        description="Its connection closes now. The app can connect again, but this connection cannot be put back."
        confirmLabel="Disconnect"
        cancelLabel="Cancel"
        danger
        onCancel={() => {
          setLeaving(null);
        }}
        onConfirm={() => {
          if (leaving !== null) drop.mutate(leaving);
          setLeaving(null);
        }}
      />
    </>
  );
}

/** The latest messages, newest first: when, which way and to or from whom, the event name, and the text. */
export function MessageLog({ messages, clients }: { messages: readonly LiveLine[]; clients: readonly LiveClient[] }) {
  return (
    <>
      <h3 className="mocks-label">Recent messages</h3>
      {messages.length === 0 ? (
        <p className="mocks-muted">Nothing yet.</p>
      ) : (
        <ul className="mocks-wire" aria-label="Recent messages">
          {[...messages].reverse().map((line, index) => {
            const route = lineRoute(line, clients);
            return (
              <li key={`${line.at}-${String(index)}`}>
                <span className="mocks-mono mocks-muted">{clock(line.at)}</span>
                <span className={`mocks-wire-way ${route.tone}`}>{route.text}</span>
                <span className="mocks-wire-text">
                  {line.event === undefined ? null : <b>{line.event} · </b>}
                  {line.text}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Text or JSON, for a message and a welcome message. */
function FormatPicker({ value, onChange, label }: { value: MessageFormat; onChange: (format: MessageFormat) => void; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(event.target.value as MessageFormat);
      }}
    >
      <option value="json">JSON</option>
      <option value="text">Text</option>
    </select>
  );
}

/** The welcome message a WebSocket route sends each client as it connects (`onConnect`), saved to backend.json. */
function OnConnect({ backend, endpoint, canWrite, onSaved }: { backend: string; endpoint: EndpointDef; canWrite: boolean; onSaved: () => Promise<void> }) {
  const api = useApi();
  const { addToast } = useToast();
  const saved = messageText(endpoint.type === 'websocket' ? endpoint.onConnect : undefined);
  const [draft, setDraft] = useState<{ text: string; format: MessageFormat } | null>(null);
  const shown = draft ?? saved;
  const made = shown.text.trim() === '' ? ({ ok: true, value: undefined } as const) : messageValue(shown.text, shown.format);
  const dirty = draft !== null && (draft.text !== saved.text || (draft.format !== saved.format && draft.text.trim() !== ''));
  const save = useMutation({
    mutationFn: () => {
      if (!made.ok) throw new Error(made.message);
      const next: Record<string, unknown> = { ...endpoint, onConnect: made.value };
      if (made.value === undefined) delete next.onConnect;
      return adminSend(api, backend, 'PUT', `/endpoints/${encodeURIComponent(endpoint.id)}`, next);
    },
    onSuccess: async () => {
      await onSaved();
      setDraft(null);
      addToast({ message: `Saved what ${endpoint.path} sends on connect.` });
    },
  });
  return (
    <>
      <div className="mocks-row-line mocks-live-head">
        <h3 className="mocks-label">On connect, send</h3>
        {canWrite ? (
          <FormatPicker
            label="Welcome message format"
            value={shown.format}
            onChange={(format) => {
              setDraft({ text: shown.text, format });
            }}
          />
        ) : null}
      </div>
      <textarea
        className="mocks-code"
        aria-label="Welcome message"
        rows={3}
        spellCheck={false}
        readOnly={!canWrite}
        placeholder={canWrite ? 'Nothing: leave it empty' : ''}
        value={shown.text}
        aria-invalid={!made.ok}
        onChange={(event) => {
          setDraft({ text: event.target.value, format: shown.format });
        }}
      />
      {made.ok ? null : <p className="mocks-error" role="alert">{made.message}</p>}
      {!canWrite && shown.text === '' ? <p className="mocks-muted">Nothing is sent on connect.</p> : null}
      {dirty ? (
        <div className="mocks-row-line" role="group" aria-label="Unsaved welcome message">
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              save.reset();
            }}
          >
            Discard
          </button>
          <button
            type="button"
            className="primary"
            disabled={!made.ok || save.isPending}
            onClick={() => {
              save.mutate();
            }}
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : null}
      {save.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(save.error)}</p>}
    </>
  );
}

/** Sends a message to every connected client or to one, as JSON or text, with an optional event name. */
function SendForm({ backend, base, clients }: { backend: string; base: string; clients: readonly LiveClient[] }) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const id = useId();
  const [target, setTarget] = useState('');
  const [format, setFormat] = useState<MessageFormat>('json');
  const [event, setEvent] = useState('');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (data: unknown) =>
      adminSend<{ sent: number }>(api, backend, 'POST', `${base}/send`, {
        data,
        ...(event.trim() === '' ? {} : { event: event.trim() }),
        ...(target === '' ? {} : { clientId: target }),
      }),
    onSuccess: async (result) => {
      setSent(`Sent to ${clientsWord(result.sent)}.`);
      await refresh();
    },
  });
  const submit = () => {
    if (send.isPending || text.trim() === '') return;
    setSent(null);
    const made = messageValue(text, format);
    if (!made.ok) {
      setProblem(made.message);
      return;
    }
    setProblem(null);
    send.mutate(made.value);
  };
  const onKey = (keyed: KeyboardEvent) => {
    if (!matchesShortcut(keyed.nativeEvent, SEND)) return;
    keyed.preventDefault();
    keyed.stopPropagation();
    submit();
  };
  return (
    <form
      className="mocks-live-send"
      aria-label="Send a message"
      onKeyDownCapture={onKey}
      onSubmit={(submitted) => {
        submitted.preventDefault();
        submit();
      }}
    >
      <label className="mocks-label" htmlFor={`${id}-to`}>
        Send to
      </label>
      <div className="mocks-try-line">
        <select
          id={`${id}-to`}
          value={target}
          onChange={(changed) => {
            setTarget(changed.target.value);
          }}
        >
          <option value="">{clients.length === 0 ? 'Everyone who connects' : `All ${clientsWord(clients.length)}`}</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {clientName(client)}
            </option>
          ))}
        </select>
        <FormatPicker label="Message format" value={format} onChange={setFormat} />
        <input
          aria-label="Event name"
          placeholder="Event name (optional)"
          value={event}
          onChange={(changed) => {
            setEvent(changed.target.value);
          }}
        />
        <button type="submit" className="primary mocks-live-go" disabled={send.isPending || text.trim() === ''} aria-keyshortcuts="Meta+Enter Control+Enter">
          {send.isPending ? 'Sending…' : 'Send'} <kbd aria-hidden="true">{shortcutLabel(SEND)}</kbd>
        </button>
      </div>
      <textarea
        className="mocks-code"
        aria-label="Message"
        rows={4}
        spellCheck={false}
        placeholder={format === 'json' ? '{ "type": "order.status" }' : 'Text to send'}
        value={text}
        onChange={(changed) => {
          setText(changed.target.value);
        }}
      />
      {problem === null ? null : <p className="mocks-error" role="alert">{problem}</p>}
      {send.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(send.error)}</p>}
      {sent === null ? null : (
        <p className="mocks-muted" role="status">
          {sent}
        </p>
      )}
    </form>
  );
}

export interface LiveViewProps {
  backend: string;
  endpoint: EndpointDef;
  kind: Extract<EndpointKind, 'websocket' | 'sse'>;
  /** The route's address, which a client opens. */
  url: string;
  canWrite: boolean;
  onSaved: () => Promise<void>;
}

/**
 * A WebSocket or server events route (E7): the connected clients and, for a WebSocket, what it sends each one on
 * connect, beside a form that sends a message to all of them or to one and the latest messages. Server events are the
 * same, send only. An editor sends, disconnects and changes the welcome message; anyone can watch.
 */
export function LiveView({ backend, endpoint, kind, url, canWrite, onSaved }: LiveViewProps) {
  const live = useLive(backend, endpoint);
  return (
    <div className="mocks-view">
      <p className="mocks-muted" role="status">
        {liveSummary(live.clients.length, live.messages.length)}
      </p>
      {live.error === null ? null : <p className="mocks-error" role="alert">{live.error}</p>}
      <div className="mocks-live">
        <div className="mocks-try-col">
          <LiveClients backend={backend} base={live.base} clients={live.clients} address={liveAddress(url, kind)} canWrite={canWrite} />
          {kind === 'websocket' ? <OnConnect key={endpoint.id} backend={backend} endpoint={endpoint} canWrite={canWrite} onSaved={onSaved} /> : null}
        </div>
        <div className="mocks-try-col">
          {canWrite ? (
            <SendForm key={endpoint.id} backend={backend} base={live.base} clients={live.clients} />
          ) : (
            <p className="mocks-muted">Sending a message needs the editor role.</p>
          )}
          <MessageLog messages={live.messages} clients={live.clients} />
        </div>
      </div>
    </div>
  );
}
