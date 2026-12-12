import { useState } from 'react';

import type { RunnerResponse } from '../api/admin-api.gen';
import { formatSize, prettyBody, statusTone } from './model';

const VIEWS = ['body', 'headers', 'timeline'] as const;
type View = (typeof VIEWS)[number];
const VIEW_NAMES: Record<View, string> = { body: 'Body', headers: 'Headers', timeline: 'Timeline' };

export type ResponsePaneProps = Readonly<{
  response: RunnerResponse | undefined;
  error: string | null;
  sending: boolean;
}>;

/** The phases of the timing breakdown, in the order they happen. A phase the exchange skipped is left out. */
const PHASES = [
  ['dnsMs', 'DNS lookup'],
  ['connectMs', 'Connect'],
  ['tlsMs', 'TLS handshake'],
  ['firstByteMs', 'Waiting for the first byte'],
  ['downloadMs', 'Download'],
] as const;

function Timeline({ response }: { response: RunnerResponse }) {
  const total = Math.max(response.timing.totalMs, 1);
  return (
    <div className="runner-timeline">
      <dl>
        {PHASES.map(([key, label]) => {
          const value = response.timing[key];
          if (value === undefined) return null;
          return (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                <span
                  className="runner-bar"
                  style={{ width: `${String(Math.max(2, (value / total) * 100))}%` }}
                  aria-hidden="true"
                />
                {value} ms
              </dd>
            </div>
          );
        })}
        <div className="runner-total">
          <dt>Total</dt>
          <dd>{response.timing.totalMs} ms</dd>
        </div>
      </dl>
      {response.redirects.length > 0 && (
        <>
          <h3 className="runner-section">Redirects followed</h3>
          <ol className="runner-redirects">
            {response.redirects.map((redirect, index) => (
              <li key={index}>
                <span className="runner-code">{redirect.status}</span> {redirect.url}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="runner-muted">
        {response.via === 'in-process'
          ? 'Answered by this backend directly, with no network call.'
          : `Answered by ${response.url}.`}
      </p>
    </div>
  );
}

/** The response (R1, R8): status, time and size, then the body, the headers or the timing breakdown. */
export function ResponsePane({ response, error, sending }: ResponsePaneProps) {
  const [view, setView] = useState<View>('body');
  const [raw, setRaw] = useState(false);
  if (sending)
    return (
      <section className="runner-response" aria-label="Response">
        <p className="runner-muted">Sending…</p>
      </section>
    );
  if (error !== null)
    return (
      <section className="runner-response" aria-label="Response">
        <p role="alert" className="runner-error">
          {error}
        </p>
      </section>
    );
  if (response === undefined)
    return (
      <section className="runner-response" aria-label="Response">
        <p className="runner-muted">Send the request to see its response here.</p>
      </section>
    );
  const pretty = prettyBody(response);
  const tone = statusTone(response.status);
  return (
    <section className="runner-response" aria-label="Response">
      <div className="runner-response-head">
        <strong className={`runner-status ${tone}`}>
          {response.status} {response.statusText}
        </strong>
        <span>{response.timing.totalMs} ms</span>
        <span aria-hidden="true">·</span>
        <span>{formatSize(response.size)}</span>
      </div>
      <div className="runner-views" role="tablist" aria-label="Response views">
        {VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            id={`runner-view-${item}`}
            aria-selected={view === item}
            aria-controls="runner-view-panel"
            onClick={() => {
              setView(item);
            }}
          >
            {VIEW_NAMES[item]}
            {item === 'headers' && <span className="runner-count">{response.headers.length}</span>}
          </button>
        ))}
      </div>
      <div
        id="runner-view-panel"
        role="tabpanel"
        aria-labelledby={`runner-view-${view}`}
        className="runner-view"
      >
        {view === 'body' ? (
          pretty === null ? (
            <p className="runner-muted">
              The body is {formatSize(response.size)} of binary data, which this view does not show.
            </p>
          ) : (
            <>
              <div className="runner-view-tools">
                <label>
                  <input
                    type="checkbox"
                    checked={raw}
                    onChange={(event) => {
                      setRaw(event.target.checked);
                    }}
                  />
                  Raw
                </label>
                {response.truncated && <span className="runner-muted">Cut at 16 MB.</span>}
              </div>
              <pre className="runner-pre" aria-label="Response body">
                {raw ? response.body : pretty}
              </pre>
            </>
          )
        ) : view === 'headers' ? (
          <table className="runner-headers" aria-label="Response headers">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {response.headers.map((header, index) => (
                <tr key={index}>
                  <td>{header.name}</td>
                  <td>{header.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Timeline response={response} />
        )}
      </div>
    </section>
  );
}
