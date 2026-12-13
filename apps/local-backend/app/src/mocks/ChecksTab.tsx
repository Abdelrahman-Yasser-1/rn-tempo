import { useMutation } from '@tanstack/react-query';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { Definition, EndpointDef, RequestEntry } from '../api/types';
import { useToast } from '../components/Toast';
import { errorMessage } from '../lib/errors';
import { SchemaView } from '../ui/SchemaView';
import { checkedParts, checkedWords, strictness, violationsOf, withStrict, type Violation } from './checks';
import { statusTone } from './routes';
import { forRoute } from './tryIt';

/** How often the request log is read again, in milliseconds. */
const READ_EVERY = 3000;
/** How many violations are listed, newest first. */
const SHOWN = 50;

const FORMAT_WORDS: Record<string, string> = { 'openapi-3.0': 'OpenAPI 3.0', 'openapi-3.1': 'OpenAPI 3.1', 'swagger-2.0': 'Swagger 2.0' };
const clock = (date: Date): string => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** The request log's entries for this route that broke the spec, read every few seconds while Checks is open. */
function useViolations(backend: string, endpoint: EndpointDef, basePath: string | undefined, enabled: boolean): { violations: Violation[]; error: string | null } {
  const api = useApi();
  const [violations, setViolations] = useState<Violation[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** The newest id read from the engine's request log, so each read asks only for what is new. */
  const lastId = useRef(0);
  const read = useCallback(async () => {
    const fresh = await adminGet<RequestEntry[]>(api, backend, `/requests?after=${String(lastId.current)}`);
    for (const entry of fresh) lastId.current = Math.max(lastId.current, entry.id);
    const found = fresh.filter(forRoute(endpoint, basePath)).flatMap(violationsOf);
    if (found.length > 0) setViolations((current) => [...found.reverse(), ...current].slice(0, SHOWN));
    setError(null);
  }, [api, backend, endpoint, basePath]);
  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;
    const tick = () => {
      read().catch((failure: unknown) => {
        if (!stopped) setError(errorMessage(failure));
      });
    };
    tick();
    const timer = setInterval(tick, READ_EVERY);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [read, enabled]);
  return { violations, error };
}

function ViolationRows({ violations }: { violations: Violation[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <table className="mocks-table" aria-label="Spec violations">
      <thead>
        <tr>
          <th scope="col">When</th>
          <th scope="col">Where</th>
          <th scope="col">Problem</th>
          <th scope="col">Result</th>
          <th scope="col">
            <span className="sr-only">Request</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {violations.map((item) => {
          const time = clock(new Date(item.entry.at));
          const shown = open === item.key;
          return (
            <Fragment key={item.key}>
              <tr>
                <td className="v">{time}</td>
                <td className="k">{item.where}</td>
                <td>{item.problem}</td>
                <td>
                  <span className={`mocks-status ${statusTone(item.entry.status)}`}>{item.entry.status === 0 ? 'closed' : item.entry.status}</span>
                </td>
                <td>
                  <button
                    type="button"
                    className="mocks-link"
                    aria-expanded={shown}
                    aria-label={`${shown ? 'Hide' : 'Show'} the request at ${time}`}
                    onClick={() => { setOpen(shown ? null : item.key); }}
                  >
                    {shown ? 'Hide' : 'Show'}
                  </button>
                </td>
              </tr>
              {shown ? (
                <tr className="mocks-checks-request">
                  <td colSpan={5}>
                    <div className="mocks-mono">
                      {item.entry.method} {item.entry.url}
                    </div>
                    {item.entry.req.body === undefined ? (
                      <p className="mocks-muted">No body.</p>
                    ) : (
                      <pre className="mocks-preview mocks-try-body" aria-label={`Request body at ${time}`}>
                        {typeof item.entry.req.body === 'string' ? item.entry.req.body : JSON.stringify(item.entry.req.body, null, 2)}
                      </pre>
                    )}
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

export interface ChecksTabProps {
  backend: string;
  endpoint: EndpointDef;
  definition: Definition;
  /** The linked OpenAPI file's name, or null when the backend has none. */
  spec: string | null;
  canWrite: boolean;
  onSaved: () => Promise<void>;
  /** Opens Import a file, to link an OpenAPI file. */
  onImport?: () => void;
}

/**
 * Checks (E5): the linked OpenAPI file's request validation for this route, the Strict switch (400 when a request breaks the
 * spec) and the requests that broke it, from the engine's request log. Without a linked file it says how to link one.
 */
export function ChecksTab({ backend, endpoint, definition, spec, canWrite, onSaved, onImport }: ChecksTabProps) {
  const api = useApi();
  const { addToast } = useToast();
  const basePath = typeof definition.basePath === 'string' ? definition.basePath : undefined;
  const checked = spec === null ? null : checkedParts(endpoint);
  const { violations, error } = useViolations(backend, endpoint, basePath, checked !== null);
  const route = `${endpoint.method} ${endpoint.path}`;
  const save = useMutation({
    mutationFn: (mode: 'log' | 'reject' | 'inherit') =>
      adminSend(api, backend, 'PUT', `/endpoints/${encodeURIComponent(endpoint.id)}`, withStrict(endpoint, mode)),
    onSuccess: async (_value, mode) => {
      await onSaved();
      addToast({ message: mode === 'inherit' ? `${route} follows the backend's setting again.` : `Strict is ${mode === 'reject' ? 'on' : 'off'} for ${route}.` });
    },
    onError: (failure) => {
      addToast({ message: errorMessage(failure), tone: 'error' });
    },
  });

  if (spec === null) {
    return (
      <div className="mocks-view">
        <section className="mocks-card" aria-labelledby="mocks-checks-title">
          <h3 className="mocks-card-head" id="mocks-checks-title">OpenAPI validation</h3>
          <div className="mocks-card-body">
            <p>No OpenAPI file is linked to this backend. Import one (OpenAPI 3 or Swagger 2) and its request schemas check every request to the routes it describes.</p>
            {canWrite && onImport !== undefined ? (
              <div>
                <button type="button" onClick={onImport}>Import a file…</button>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  const record = (definition.imports ?? []).filter((item) => FORMAT_WORDS[item.format] !== undefined).at(-1);
  const strict = strictness(endpoint, definition);
  const on = strict.schemas === 'reject' && strict.headers === 'reject';
  const mixed = strict.schemas !== strict.headers;
  const request = endpoint.type === 'static' ? endpoint.request : undefined;
  return (
    <div className="mocks-view">
      <section className="mocks-card" aria-labelledby="mocks-checks-title">
        <div className="mocks-card-head">
          <h3 id="mocks-checks-title">OpenAPI validation</h3>
          <span className="mocks-mono mocks-muted">
            {spec}
            {record === undefined ? '' : ` · ${FORMAT_WORDS[record.format] ?? record.format}`}
          </span>
        </div>
        <div className="mocks-card-body">
          {checked === null ? (
            <p>This route is not in {spec}, so its requests are not checked.</p>
          ) : (
            <>
              <p>Checks the {checkedWords(checked)} of every request against {spec}.</p>
              <div className="mocks-row-line">
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label="Strict: respond 400 when a request breaks the spec"
                  className="mocks-switch"
                  disabled={!canWrite || save.isPending}
                  onClick={() => { save.mutate(on ? 'log' : 'reject'); }}
                >
                  <i aria-hidden="true" />
                </button>
                <span>Strict: respond 400 when a request breaks the spec</span>
              </div>
              <p className="mocks-muted">
                {on
                  ? 'A request that breaks it gets 400 naming the wrong fields; the route does not run.'
                  : mixed
                    ? `Only ${strict.schemas === 'reject' ? 'wrong params, query and body fields' : 'missing required headers'} get 400; the rest is only listed here.`
                    : 'A request that breaks it gets the normal response and is only listed here.'}{' '}
                {strict.ownSetting ? 'Set on this route.' : 'Same as the backend.'}
                {strict.ownSetting && canWrite ? (
                  <>
                    {' '}
                    <button type="button" className="mocks-link" disabled={save.isPending} onClick={() => { save.mutate('inherit'); }}>
                      Use the backend's setting
                    </button>
                  </>
                ) : null}
              </p>
              {request === undefined || (request.params === undefined && request.query === undefined && request.body === undefined) ? null : (
                <details className="mocks-schema">
                  <summary>Schemas from {spec}</summary>
                  {request.params === undefined ? null : <SchemaView schema={request.params} label="Path parameters" />}
                  {request.query === undefined ? null : <SchemaView schema={request.query} label="Query" />}
                  {request.body === undefined ? null : <SchemaView schema={request.body} label={request.bodyRequired === true ? 'Body (required)' : 'Body'} />}
                </details>
              )}
              <h4 className="mocks-label">Spec violations</h4>
              {error !== null ? (
                <p className="mocks-muted">The request log could not be read: {error}</p>
              ) : violations.length === 0 ? (
                <p className="mocks-muted">No request to this route has broken the spec since the backend started.</p>
              ) : (
                <ViolationRows violations={violations} />
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
