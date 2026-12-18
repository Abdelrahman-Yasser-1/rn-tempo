import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import type { RunnerLiveKind, RunnerLiveMessage } from '../api/admin-api.gen';
import { shortcutLabel } from '../commands/registry';

import {
  directionLabel,
  filterMessages,
  fullData,
  messageProblem,
  summary,
  timeOf,
  type DirectionFilter,
  type MessageFormat,
} from './live';
import type { LiveState } from './useLive';
import './live.css';

const VIEWS = ['messages', 'headers'] as const;
type View = (typeof VIEWS)[number];
const DIRECTIONS: readonly { id: DirectionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in', label: 'Received' },
  { id: 'out', label: 'Sent' },
];

export type LivePaneProps = Readonly<{
  /** The Response below switch, shown in the head (UX-15). */
  layoutToggle?: ReactNode;
  kind: RunnerLiveKind;
  live: LiveState;
  /** Sends text on the WebSocket; answers why it failed, or `null`. Left out when the user can't send. */
  onSend?: (text: string) => Promise<string | null>;
  onClear: () => void;
}>;

/** One message of the list: its time, direction, event name and first line, opening to the whole data. */
function MessageRow({ message }: { message: RunnerLiveMessage }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null);
  const direction = directionLabel(message);
  const full = fullData(message);
  return (
    <li className={`live-row ${message.direction}`}>
      <button
        type="button"
        className="live-row-head"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <time dateTime={message.at}>{timeOf(message.at)}</time>
        <span className="live-dir" title={direction.words}>
          <span aria-hidden="true">{direction.arrow}</span>
          <span className="live-sr">{direction.words}</span>
        </span>
        {message.event !== undefined && <span className="live-event">{message.event}</span>}
        <span className="live-summary">{summary(message)}</span>
        {message.truncated === true && <span className="live-cut">cut at 1 MB</span>}
      </button>
      {open && (
        <div className="live-row-body">
          {message.eventId !== undefined && (
            <p className="runner-muted">Event id: {message.eventId}</p>
          )}
          {message.type === 'binary' && (
            <p className="runner-muted">Binary data, shown as base64.</p>
          )}
          <pre>{full}</pre>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(message.data).then(
                () => {
                  setCopied('done');
                },
                () => {
                  setCopied('failed');
                },
              );
            }}
          >
            {copied === 'done' ? 'Copied' : copied === 'failed' ? 'Copy failed' : 'Copy'}
          </button>
        </div>
      )}
    </li>
  );
}

/** The box that sends a message on an open WebSocket, as text or as checked JSON. */
function Composer({
  onSend,
  disabled,
}: {
  onSend: (text: string) => Promise<string | null>;
  disabled: boolean;
}) {
  const [text, setText] = useState('');
  const [format, setFormat] = useState<MessageFormat>('text');
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const send = () => {
    if (disabled || sending) return;
    const reason = messageProblem(text, format);
    setProblem(reason);
    if (reason !== null) return;
    setSending(true);
    void onSend(text).then((failed) => {
      setSending(false);
      setProblem(failed);
      if (failed === null) setText('');
    });
  };
  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key === 'Enter'
    ) {
      // The request line takes this key for Connect: here it sends the message instead.
      event.preventDefault();
      event.stopPropagation();
      send();
    }
  };
  return (
    <div className="live-composer">
      <div className="live-composer-tools">
        <label>
          <span className="live-sr">Message format</span>
          <select
            aria-label="Message format"
            value={format}
            onChange={(event) => {
              setFormat(event.target.value === 'json' ? 'json' : 'text');
              setProblem(null);
            }}
          >
            <option value="text">Text</option>
            <option value="json">JSON</option>
          </select>
        </label>
        <button
          type="button"
          className="primary"
          disabled={disabled || sending || text === ''}
          onClick={send}
        >
          {sending ? 'Sending…' : 'Send message'}
          <kbd aria-hidden="true">{shortcutLabel({ key: 'Enter' })}</kbd>
        </button>
      </div>
      <textarea
        aria-label="Message"
        spellCheck={false}
        rows={3}
        value={text}
        placeholder={disabled ? 'Connect to send messages.' : 'A message to send'}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
        onKeyDown={keyDown}
      />
      {problem !== null && (
        <p role="alert" className="runner-error">
          {problem}
        </p>
      )}
    </div>
  );
}

/** The state line: connecting, connected (with the status and subprotocol) or closed (with why). */
function StateLine({ kind, live }: { kind: RunnerLiveKind; live: LiveState }) {
  const session = live.session;
  if (live.opening) return <strong className="runner-status">Connecting…</strong>;
  if (session === undefined) return null;
  if (session.state === 'open')
    return (
      <>
        <strong className="runner-status ok">Connected</strong>
        <span>{session.status}</span>
        {session.protocol !== undefined && <span>{session.protocol}</span>}
        <span aria-hidden="true">·</span>
        <span>
          {kind === 'websocket' ? `${String(session.sent)} sent, ` : ''}
          {session.received} received
        </span>
      </>
    );
  return (
    <>
      <strong className="runner-status bad">Closed</strong>
      {session.closeReason !== undefined && <span>{session.closeReason}</span>}
    </>
  );
}

/**
 * The messages of a live request (T17.E7), in place of the response: the state of the connection, the messages as they
 * arrive (newest last), filters, the handshake headers and, for a WebSocket, a box to send messages.
 */
export function LivePane({ kind, live, onSend, onClear, layoutToggle }: LivePaneProps) {
  const [view, setView] = useState<View>('messages');
  const [direction, setDirection] = useState<DirectionFilter>('all');
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const follow = useRef(true);
  const shown = filterMessages(live.messages, direction, text);
  const count = shown.length;

  // The list follows new messages while it is scrolled to the end.
  useEffect(() => {
    const element = list.current;
    if (element !== null && follow.current) element.scrollTop = element.scrollHeight;
  }, [count]);

  const session = live.session;
  const what = kind === 'websocket' ? 'WebSocket' : 'event stream';
  return (
    <section className="runner-response live-pane" aria-label="Messages">
      <div className="runner-response-head">
        <StateLine kind={kind} live={live} />
        {live.messages.length > 0 && (
          <button type="button" className="runner-head-action" onClick={onClear}>
            Clear
          </button>
        )}
        {layoutToggle}
      </div>
      {live.error !== null && (
        <p role="alert" className="runner-error">
          {live.error}
        </p>
      )}
      {session === undefined && !live.opening ? (
        live.error === null && (
          <p className="runner-muted">
            {kind === 'websocket'
              ? 'Connect to open the WebSocket. Messages both ways show here, and you can send your own.'
              : 'Connect to open the event stream. Events show here as the server sends them.'}
          </p>
        )
      ) : (
        <>
          <div className="runner-views" role="tablist" aria-label="Connection views">
            {VIEWS.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                id={`live-view-${item}`}
                aria-selected={view === item}
                aria-controls="live-view-panel"
                onClick={() => {
                  setView(item);
                }}
              >
                {item === 'messages' ? 'Messages' : 'Headers'}
                <span className="runner-count">
                  {item === 'messages' ? live.messages.length : (session?.headers.length ?? 0)}
                </span>
              </button>
            ))}
          </div>
          <div
            id="live-view-panel"
            role="tabpanel"
            aria-labelledby={`live-view-${view}`}
            className="live-view"
          >
            {view === 'headers' ? (
              session === undefined || session.headers.length === 0 ? (
                <p className="runner-muted">No headers yet.</p>
              ) : (
                <table className="runner-headers" aria-label="Handshake headers">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {session.headers.map((header, index) => (
                      <tr key={index}>
                        <td>{header.name}</td>
                        <td>{header.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : (
              <>
                <div className="live-tools">
                  {kind === 'websocket' && (
                    <div className="live-seg" role="group" aria-label="Show">
                      {DIRECTIONS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={direction === item.id}
                          onClick={() => {
                            setDirection(item.id);
                          }}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    type="search"
                    aria-label="Filter messages"
                    placeholder="Filter messages"
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                    }}
                  />
                </div>
                {live.dropped > 0 && (
                  <p className="runner-muted">
                    {live.dropped} older {live.dropped === 1 ? 'message was' : 'messages were'} no
                    longer kept. The engine keeps the newest 1,000.
                  </p>
                )}
                {shown.length === 0 ? (
                  <p className="runner-muted">
                    {live.messages.length === 0
                      ? `Nothing on the ${what} yet.`
                      : 'No message matches the filter.'}
                  </p>
                ) : (
                  <ol
                    ref={list}
                    className="live-list"
                    aria-label="Messages, newest last"
                    onScroll={(event) => {
                      const element = event.currentTarget;
                      follow.current =
                        element.scrollHeight - element.scrollTop - element.clientHeight < 24;
                    }}
                  >
                    {shown.map((message) => (
                      <MessageRow key={message.seq} message={message} />
                    ))}
                  </ol>
                )}
              </>
            )}
          </div>
        </>
      )}
      {kind === 'websocket' && onSend !== undefined && (
        <Composer onSend={onSend} disabled={session?.state !== 'open'} />
      )}
    </section>
  );
}
