import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { CollectionDef, EndpointDef } from '../api/types';
import { useToast } from '../components/Toast';
import { errorMessage } from '../lib/errors';
import { Switch } from '../ui/controls';
import { JsonEditor } from '../ui/JsonEditor';
import { useRequestRules } from './useRequestRules';
import {
  collectionRows,
  crudTakesBody,
  exampleText,
  headerProblem,
  headerRows,
  paramRows,
  parseExample,
  schemaRows,
  withDraft,
  type FieldRow,
  type HeaderRow,
} from './request';

/** A Required or Needs sign-in switch. Without `onChange` it only shows the value. */
function RouteSwitch({ on, label, onChange, locked = false }: { on: boolean; label: string; onChange?: (on: boolean) => void; locked?: boolean }) {
  return <Switch checked={on} label={label} disabled={onChange === undefined || locked} onChange={(next) => { onChange?.(next); }} />;
}

/** A read-only table of path params, query params or body fields. */
function FieldTable({ rows, label, nameTitle, showExample = false, locked = false }: { rows: FieldRow[]; label: string; nameTitle: string; showExample?: boolean; locked?: boolean }) {
  return (
    <table className="mocks-table" aria-label={label}>
      <thead>
        <tr>
          <th scope="col">{nameTitle}</th>
          <th scope="col">{showExample ? 'Example' : 'Type'}</th>
          <th scope="col">Required</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <td className="k">{row.name}</td>
            <td className="v">{showExample ? (row.example ?? row.type) : row.type}</td>
            <td>
              <RouteSwitch on={row.required} label={`${row.name} required`} locked={locked} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Edits {
  signIn?: boolean;
  headers?: HeaderRow[];
  example?: string;
}

const sameHeaders = (a: readonly HeaderRow[], b: readonly HeaderRow[]): boolean =>
  JSON.stringify(a.map((row) => [row.name.trim(), row.example, row.required])) === JSON.stringify(b.map((row) => [row.name.trim(), row.example, row.required]));

/**
 * The Request tab of a route (E2): its path params, query, headers with Required, Needs sign-in and the body. A fixed
 * response's headers and example body are edited here and saved to backend.json through `PUT /endpoints/:id`.
 */
export function RequestTab({
  backend,
  endpoint,
  collections,
  canWrite,
  onSaved,
  onOpenTable,
}: {
  backend: string;
  endpoint: EndpointDef;
  collections: readonly CollectionDef[];
  canWrite: boolean;
  onSaved: () => Promise<void>;
  onOpenTable?: (collection: string) => void;
}) {
  const api = useApi();
  const { addToast } = useToast();
  const [edits, setEdits] = useState<Edits>({});
  const nextKey = useRef(0);
  const describes = endpoint.type === 'static';
  const editable = canWrite && describes;
  const savedHeaders = headerRows(endpoint);
  const savedExample = exampleText(endpoint);
  const signIn = edits.signIn ?? endpoint.auth === 'bearer';
  const headers = edits.headers ?? savedHeaders;
  const example = edits.example ?? savedExample;
  const parsed = parseExample(example);
  const exampleError = parsed !== undefined && 'error' in parsed;
  const problem = headerProblem(headers, signIn);
  const exampleValue = parsed !== undefined && 'value' in parsed ? parsed.value : undefined;
  const savedValue = endpoint.type === 'static' ? endpoint.request?.example : undefined;
  const dirty =
    signIn !== (endpoint.auth === 'bearer') ||
    !sameHeaders(headers, savedHeaders) ||
    exampleError ||
    JSON.stringify(exampleValue) !== JSON.stringify(savedValue);
  const route = `${endpoint.method} ${endpoint.path}`;

  const save = useMutation({
    mutationFn: () =>
      adminSend(
        api,
        backend,
        'PUT',
        `/endpoints/${encodeURIComponent(endpoint.id)}`,
        withDraft(endpoint, { signIn, headers, example: exampleValue }),
      ),
    onSuccess: async () => {
      await onSaved();
      setEdits({});
      addToast({ message: `Saved the request of ${route}.` });
    },
  });

  const setHeaders = (rows: HeaderRow[]) => {
    setEdits((current) => ({ ...current, headers: rows }));
  };
  const change = (row: HeaderRow, patch: Partial<HeaderRow>) => {
    setHeaders(headers.map((item) => (item.key === row.key ? { ...item, ...patch } : item)));
  };
  const addHeader = () => {
    nextKey.current += 1;
    setHeaders([...headers, { key: `new${String(nextKey.current)}`, name: '', example: '', required: false }]);
  };

  const params = paramRows(endpoint);
  const query = schemaRows(endpoint.type === 'static' ? endpoint.request?.query : undefined);
  const collection = endpoint.type === 'crud' ? collections.find((item) => item.name === endpoint.collection) : undefined;
  const builtin = useRequestRules(backend, endpoint);
  const bodyRows = endpoint.type === 'crud' ? collectionRows(endpoint, collection) : schemaRows(endpoint.type === 'static' ? endpoint.request?.body : builtin?.schema);

  return (
    <div className="mocks-request">
      <div className="mocks-request-col">
        <h3 className="mocks-label">Query</h3>
        {query.length === 0 ? <p className="mocks-muted">No query params.</p> : <FieldTable rows={query} label="Query" nameTitle="Name" showExample />}

        <h3 className="mocks-label">Headers</h3>
        <table className="mocks-table" aria-label="Headers">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Example</th>
              <th scope="col">Required</th>
              {editable ? <th scope="col"><span className="signal-sr-only">Remove</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {signIn ? (
              <tr className="inherit">
                <td className="k">
                  Authorization <span className="mocks-badge">inherited</span>
                </td>
                <td className="v">Bearer {'{{token}}'}</td>
                <td>
                  <RouteSwitch on label="Authorization required, set by Needs sign-in" locked />
                </td>
                {editable ? <td /> : null}
              </tr>
            ) : null}
            {headers.map((row, index) => (
              <tr key={row.key}>
                {editable ? (
                  <>
                    <td>
                      <input aria-label={`Header ${String(index + 1)} name`} value={row.name} placeholder="Name" onChange={(event) => { change(row, { name: event.target.value }); }} />
                    </td>
                    <td>
                      <input aria-label={`Header ${String(index + 1)} example`} value={row.example} placeholder="Example" onChange={(event) => { change(row, { example: event.target.value }); }} />
                    </td>
                  </>
                ) : (
                  <>
                    <td className="k">{row.name}</td>
                    <td className="v">{row.example}</td>
                  </>
                )}
                <td>
                  <RouteSwitch on={row.required} label={`${row.name.trim() === '' ? `Header ${String(index + 1)}` : row.name} required`} {...(editable ? { onChange: (on: boolean) => { change(row, { required: on }); } } : {})} />
                </td>
                {editable ? (
                  <td>
                    <button
                      type="button"
                      className="mocks-icon"
                      aria-label={`Remove ${row.name.trim() === '' ? `header ${String(index + 1)}` : row.name}`}
                      onClick={() => { setHeaders(headers.filter((item) => item.key !== row.key)); }}
                    >
                      ×
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
            {!signIn && headers.length === 0 && !editable ? (
              <tr>
                <td colSpan={3} className="mocks-muted">No request headers.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
        {editable ? (
          <button type="button" className="mocks-add-row" onClick={addHeader}>
            + Add header
          </button>
        ) : null}

        <div className="mocks-signin">
          <RouteSwitch on={signIn} label="Needs sign-in" {...(canWrite ? { onChange: (on: boolean) => { setEdits((current) => ({ ...current, signIn: on })); } } : {})} />
          <span aria-hidden="true">Needs sign-in</span>
          <span className="mocks-muted">adds a required Authorization header</span>
        </div>
      </div>

      <div className="mocks-request-col">
        <h3 className="mocks-label">Path params</h3>
        {params.length === 0 ? (
          <p className="mocks-muted">
            None in <span className="mocks-mono">{endpoint.path}</span>.
          </p>
        ) : (
          <>
            <FieldTable rows={params} label="Path params" nameTitle="Name" locked />
            <p className="mocks-muted">From :name in the path. Rename the path to change them.</p>
          </>
        )}

        <div className="mocks-body-head">
          <h3 className="mocks-label">Body</h3>
          {endpoint.type === 'crud' && onOpenTable !== undefined ? (
            <button type="button" className="mocks-link" aria-label={`Open the ${endpoint.collection} table in Content`} onClick={() => { onOpenTable(endpoint.collection); }}>
              Fields from <u>{endpoint.collection}</u> →
            </button>
          ) : null}
        </div>
        {describes ? (
          <div className="mocks-editor">
            <div className="mocks-editor-tool">
              <span className="mocks-muted">Example body · used by Try it</span>
              {parsed === undefined ? null : (
                <span className={exampleError ? 'mocks-chip failed' : 'mocks-chip healthy'}>{exampleError ? 'not valid JSON' : 'valid JSON'}</span>
              )}
            </div>
            <JsonEditor
              label="Example body"
              value={example}
              onChange={(value) => { setEdits((current) => ({ ...current, example: value })); }}
              schema={endpoint.request?.body}
              saved={savedExample}
              height={150}
              invalid={exampleError}
              readOnly={!editable}
            />
          </div>
        ) : null}
        {endpoint.type === 'crud' && !crudTakesBody(endpoint) ? <p className="mocks-muted">No body: this route reads only its path and query.</p> : null}
        {endpoint.type === 'crud' && crudTakesBody(endpoint) && collection === undefined ? (
          <p className="mocks-muted">The {endpoint.collection} table does not exist.</p>
        ) : null}
        {builtin === null ? null : (
          <>
            <p className="mocks-muted">
              Built-in rules of this route. {builtin.required ? 'A body is required.' : 'The body is optional.'}
            </p>
            {builtin.example === undefined ? null : (
              <div className="mocks-editor">
                <div className="mocks-editor-tool">
                  <span className="mocks-muted">Example body · used by Try it</span>
                </div>
                <JsonEditor label="Example body" value={JSON.stringify(builtin.example, null, 2)} onChange={() => undefined} schema={builtin.schema} height={120} readOnly />
              </div>
            )}
          </>
        )}
        {endpoint.type !== 'crud' && !describes && builtin === null ? <p className="mocks-muted">No body rules: anything is accepted.</p> : null}
        {bodyRows.length === 0 ? null : (
          <>
            <h3 className="mocks-label">Body fields</h3>
            <FieldTable rows={bodyRows} label="Body fields" nameTitle="Field" />
          </>
        )}
      </div>

      {canWrite && (dirty || save.isPending) ? (
        <div className="mocks-save" role="group" aria-label="Unsaved request changes">
          {problem === null ? null : <p className="mocks-error" role="alert">{problem}</p>}
          {exampleError ? <p className="mocks-error" role="alert">The example body is not valid JSON.</p> : null}
          {save.error === null ? null : <p className="mocks-error" role="alert">{errorMessage(save.error)}</p>}
          <span className="mocks-muted">Unsaved changes</span>
          <button type="button" disabled={save.isPending} onClick={() => { setEdits({}); save.reset(); }}>
            Discard
          </button>
          <button type="button" className="primary" disabled={save.isPending || problem !== null || exampleError} onClick={() => { save.mutate(); }}>
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
