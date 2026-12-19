import { useState, type ReactNode } from 'react';

import type {
  RunnerExample,
  RunnerExampleSaved,
  RunnerResponse,
  RunnerSavedScenario,
} from '../api/admin-api.gen';

import { describeCheck, type TestsOutcome } from './checks';
import { formatSize, statusTone } from './model';
import { ResponseBody } from './ResponseBody';
import { ResponseCookies, setCookiesOf, type CookieJarAccess } from './ResponseCookies';
import { ExamplePicker, ExampleView, SaveExampleDialog } from './ResponseExamples';
import { SaveMockDialog } from './SaveMockDialog';

const VIEWS = ['body', 'headers', 'cookies', 'timeline', 'tests'] as const;
type View = (typeof VIEWS)[number];
const VIEW_NAMES: Record<View, string> = {
  body: 'Body',
  headers: 'Headers',
  cookies: 'Cookies',
  timeline: 'Timeline',
  tests: 'Tests',
};

export type ResponsePaneProps = Readonly<{
  /** The Response below switch, shown in the head (UX-15). */
  layoutToggle?: ReactNode;
  response: RunnerResponse | undefined;
  error: string | null;
  sending: boolean;
  /** The method sent, for saving the response as a mock scenario. */
  method?: string;
  /** Saves the response as a scenario of the endpoint that answers it; left out when the user can't edit. */
  saveMock?: (name: string, replace: boolean) => Promise<RunnerSavedScenario>;
  /** The checks run on this response, when the request has any. */
  tests?: TestsOutcome | undefined;
  checking?: boolean;
  /** Whether the request has checks or variables, so the Tests view is offered. */
  hasChecks?: boolean;
  /** Where the copied variables can be kept; left out when the user can't edit. */
  copyTo?: CopyTarget | undefined;
  /** The backend's cookie jar, shown under Cookies. */
  jar?: CookieJarAccess | undefined;
  /** The saved request's name and examples, when the tab is a saved request. */
  requestName?: string | undefined;
  examples?: readonly RunnerExample[] | undefined;
  /** Keeps the response as a named example in the request's file; left out when the user can't edit. */
  saveExample?: ((name: string) => Promise<RunnerExampleSaved>) | undefined;
  deleteExample?: ((name: string) => Promise<void>) | undefined;
}>;

/**
 * The active environment the copied variables can be put into. `save` answers what it did, in words; it is left out for
 * a built-in environment, which can't be changed.
 */
export type CopyTarget = Readonly<{
  environment: string;
  save?: (values: Record<string, string>) => Promise<string>;
}>;

/** Puts the variables a request's checks copied into the active environment, so the next request can use them. */
function CopyToEnvironment({
  target,
  values,
}: {
  target: CopyTarget;
  values: Record<string, string>;
}) {
  const [state, setState] = useState<
    | { kind: 'idle' }
    | { kind: 'saving' }
    | { kind: 'done'; text: string }
    | { kind: 'failed'; text: string }
  >({ kind: 'idle' });
  const { save } = target;
  if (save === undefined)
    return (
      <p className="runner-muted">
        {target.environment} can’t be changed. Pick another environment to keep these values.
      </p>
    );
  return (
    <div className="runner-copy-env">
      <button
        type="button"
        disabled={state.kind === 'saving'}
        onClick={() => {
          setState({ kind: 'saving' });
          save(values).then(
            (text) => {
              setState({ kind: 'done', text });
            },
            (reason: unknown) => {
              setState({
                kind: 'failed',
                text: reason instanceof Error ? reason.message : String(reason),
              });
            },
          );
        }}
      >
        {state.kind === 'saving' ? 'Saving…' : `Put in ${target.environment}`}
      </button>
      {state.kind === 'done' && (
        <span role="status" className="runner-copy-done">
          {state.text}
        </span>
      )}
      {state.kind === 'failed' && (
        <span role="alert" className="runner-error">
          The values were not saved: {state.text}
        </span>
      )}
    </div>
  );
}

/** The checks' results (T17.E5): pass or fail for each, then the variables copied from the response. */
function TestsView({
  tests,
  checking,
  copyTo,
}: {
  tests: TestsOutcome | undefined;
  checking: boolean;
  copyTo: CopyTarget | undefined;
}) {
  if (checking) return <p className="runner-muted">Running checks…</p>;
  if (tests?.error !== undefined)
    return (
      <p role="alert" className="runner-error">
        The checks could not run: {tests.error}
      </p>
    );
  const outcome = tests?.outcome;
  if (outcome === undefined)
    return <p className="runner-muted">Send the request again to run its checks.</p>;
  const failed = outcome.results.filter((result) => !result.passed).length;
  const total = outcome.results.length;
  const variables = Object.entries(outcome.variables);
  return (
    <div className="runner-test-results">
      {total > 0 && (
        <p className={`runner-test-summary ${failed === 0 ? 'ok' : 'bad'}`} role="status">
          {failed === 0
            ? `All ${String(total)} ${total === 1 ? 'check' : 'checks'} passed.`
            : `${String(failed)} of ${String(total)} ${total === 1 ? 'check' : 'checks'} failed.`}
        </p>
      )}
      {total > 0 && (
        <ul className="runner-test-list" aria-label="Check results">
          {outcome.results.map((result, index) => (
            <li key={index} className={result.passed ? 'ok' : 'bad'}>
              <strong>{result.passed ? 'Passed' : 'Failed'}</strong>{' '}
              <span className="runner-code">{describeCheck(result.check)}</span>
              {!result.passed && (
                <span className="runner-test-detail">
                  {result.message ?? ''}
                  {result.actual !== undefined && ` Got ${result.actual}.`}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {(variables.length > 0 || outcome.missing.length > 0) && (
        <>
          <h3 className="runner-section">Variables</h3>
          {variables.length > 0 && (
            <table className="runner-headers" aria-label="Variables copied">
              <thead>
                <tr>
                  <th scope="col">Variable</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody>
                {variables.map(([name, value]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {variables.length > 0 && copyTo !== undefined && (
            <CopyToEnvironment
              key={`${copyTo.environment} ${JSON.stringify(outcome.variables)}`}
              target={copyTo}
              values={outcome.variables}
            />
          )}
          {outcome.missing.length > 0 && (
            <p className="runner-problem">Found nothing for {outcome.missing.join(', ')}.</p>
          )}
        </>
      )}
    </div>
  );
}

/** A scenario name from the path the response came from and its status (`checkout-200`). */
export function suggestedScenario(url: string, status: number): string {
  let last: string;
  try {
    last =
      new URL(url).pathname
        .split('/')
        .filter((part) => part !== '')
        .pop() ?? '';
  } catch {
    last = '';
  }
  const slug = last.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${slug === '' || /^\d+$/.test(slug) ? 'saved' : slug}-${String(status)}`;
}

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

/** What a send to this backend's own login, refresh or logout did to the Local environment's token. */
const LOCAL_TOKEN_NOTES: Record<NonNullable<RunnerResponse['localToken']>, string> = {
  saved: 'Signed in: the token is kept as {{token}} in Local, for the requests you send next.',
  cleared: 'Signed out: {{token}} is no longer kept in Local.',
  failed: 'Signed in, but the token could not be kept in Local: the keychain refused.',
};

/** The response (R1, R8): status, time and size, then the body, the headers or the timing breakdown. */
export function ResponsePane({
  response,
  error,
  sending,
  method,
  saveMock,
  tests,
  checking = false,
  hasChecks = false,
  copyTo,
  jar,
  requestName,
  examples = [],
  saveExample,
  deleteExample,
  layoutToggle,
}: ResponsePaneProps) {
  const [view, setView] = useState<View>('body');
  const [savingMock, setSavingMock] = useState(false);
  const [savingExample, setSavingExample] = useState(false);
  const [openExample, setOpenExample] = useState<string | null>(null);
  const shownExample = examples.find((example) => example.name === openExample);
  if (shownExample !== undefined)
    return (
      <ExampleView
        example={shownExample}
        remove={deleteExample}
        onBack={() => {
          setOpenExample(null);
        }}
      />
    );
  const picker = <ExamplePicker examples={examples} onOpen={setOpenExample} />;
  // The layout switch shows in every state, not only once a response has come (UX-15).
  const emptyHead = layoutToggle === undefined ? null : <div className="runner-response-head">{layoutToggle}</div>;
  if (sending)
    return (
      <section className="runner-response" aria-label="Response">
        {emptyHead}
        <p className="runner-muted">Sending…</p>
      </section>
    );
  if (error !== null)
    return (
      <section className="runner-response" aria-label="Response">
        {emptyHead}
        <p role="alert" className="runner-error">
          {error}
        </p>
      </section>
    );
  if (response === undefined)
    return (
      <section className="runner-response" aria-label="Response">
        {emptyHead}
        <p className="runner-muted">Send the request to see its response here.</p>
        {picker}
      </section>
    );
  const tone = statusTone(response.status);
  const views = VIEWS.filter((item) => item !== 'tests' || hasChecks || tests !== undefined);
  const shown: View = views.includes(view) ? view : 'body';
  const results = tests?.outcome?.results ?? [];
  const passedCount = results.filter((result) => result.passed).length;
  return (
    <section className="runner-response" aria-label="Response">
      <div className="runner-response-head">
        <strong className={`runner-status ${tone}`}>
          {response.status} {response.statusText}
        </strong>
        <span>{response.timing.totalMs} ms</span>
        <span aria-hidden="true">·</span>
        <span>{formatSize(response.size)}</span>
        {saveMock !== undefined && method !== undefined && (
          <button
            type="button"
            className="runner-head-action"
            onClick={() => {
              setSavingMock(true);
            }}
          >
            Save as mock
          </button>
        )}
        {saveExample !== undefined && response.encoding === 'utf8' && !response.truncated && (
          <button
            type="button"
            className="runner-head-action"
            onClick={() => {
              setSavingExample(true);
            }}
          >
            Save as example
          </button>
        )}
        {picker}
        {layoutToggle}
      </div>
      {response.localToken !== undefined && (
        <p className="runner-muted runner-local-token" role="status">
          {LOCAL_TOKEN_NOTES[response.localToken]}
        </p>
      )}
      {savingExample && saveExample !== undefined && (
        <SaveExampleDialog
          requestName={requestName ?? 'The request'}
          suggested={`${response.status} ${response.statusText}`.trim()}
          existing={examples}
          save={saveExample}
          onClose={() => {
            setSavingExample(false);
          }}
        />
      )}
      {savingMock && saveMock !== undefined && method !== undefined && (
        <SaveMockDialog
          target={`${method} ${response.url}`}
          suggested={suggestedScenario(response.url, response.status)}
          save={saveMock}
          onClose={() => {
            setSavingMock(false);
          }}
        />
      )}
      <div className="runner-views" role="tablist" aria-label="Response views">
        {views.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            id={`runner-view-${item}`}
            aria-selected={shown === item}
            aria-controls="runner-view-panel"
            onClick={() => {
              setView(item);
            }}
          >
            {VIEW_NAMES[item]}
            {item === 'headers' && <span className="runner-count">{response.headers.length}</span>}
            {item === 'cookies' && setCookiesOf(response.headers).length > 0 && (
              <span className="runner-count">{setCookiesOf(response.headers).length}</span>
            )}
            {item === 'tests' && results.length > 0 && (
              <span className={`runner-count ${passedCount === results.length ? 'ok' : 'bad'}`}>
                {passedCount}/{results.length}
              </span>
            )}
          </button>
        ))}
      </div>
      <div
        id="runner-view-panel"
        role="tabpanel"
        aria-labelledby={`runner-view-${shown}`}
        className="runner-view"
      >
        {shown === 'body' ? (
          <ResponseBody response={response} />
        ) : shown === 'headers' ? (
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
        ) : shown === 'cookies' ? (
          <ResponseCookies headers={response.headers} jar={jar} />
        ) : shown === 'tests' ? (
          <TestsView tests={tests} checking={checking} copyTo={copyTo} />
        ) : (
          <Timeline response={response} />
        )}
      </div>
    </section>
  );
}
