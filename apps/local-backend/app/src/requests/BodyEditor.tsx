import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import type {
  RunnerBodySchema,
  RunnerGraphqlBody,
  RunnerGraphqlSchema,
  RunnerRequest,
} from '../api/admin-api.gen';
import type { JsonSchema } from '../api/types';
import { KeyValueTable, type KeyValueLabels } from '../components/KeyValueTable';
import { errorMessage } from '../lib/errors';
import { JsonEditor } from '../ui/JsonEditor';

import {
  BODY_MODES,
  contentTypeHeader,
  decodeForm,
  emptyField,
  encodeForm,
  fieldsOf,
  FILE_NOTE,
  formRows,
  jsonProblem,
  modeOf,
  RAW_TYPES,
  switchMode,
  URLENCODED,
  variablesProblem,
  withContentType,
} from './body';
import { bodyFields, bodyGaps, starterBody } from './bodyHints';
import { graphqlCompletions, indexSchema, type GraphqlCompletion } from './graphqlComplete';
import { reconcile, type Row, type RowTable } from './model';
import { Radio } from '../ui/controls';

export type BodyEditorProps = Readonly<{
  request: RunnerRequest;
  rows: Readonly<Partial<Record<RowTable, readonly Row[]>>>;
  onChange: (request: RunnerRequest, table?: RowTable, rows?: readonly Row[]) => void;
  /** Fetches the GraphQL schema from the request's URL (the engine sends the introspection query). */
  introspect?: (request: RunnerRequest) => Promise<RunnerGraphqlSchema>;
  /** The body the endpoint this request goes to expects, when it is one of this backend's. */
  bodyHint?: RunnerBodySchema;
}>;

const fieldLabels = (what: string, add: string): KeyValueLabels => ({
  table: what,
  enabled: 'On',
  key: 'Field',
  value: 'Value',
  description: 'Note',
  add,
  rowMenu: 'Row actions',
  delete: 'Delete',
  bulk: 'Bulk edit',
  bulkInput: `${what}, one per line as name: value`,
});

/** The body (R3, R4, R7): a mode switch, then the editor for that mode. */
export function BodyEditor({ request, rows, onChange, introspect, bodyHint }: BodyEditorProps) {
  const mode = modeOf(request);
  const body = request.body;
  return (
    <div className="runner-body">
      <div className="runner-body-bar">
        <div className="runner-body-kinds" role="radiogroup" aria-label="Body type">
          {BODY_MODES.map((item) => (
            <label key={item.id} className={mode === item.id ? 'on' : undefined}>
              <Radio
                name="runner-body-kind"
                checked={mode === item.id}
                onChange={() => {
                  onChange(switchMode(request, item.id), 'form', []);
                }}
              />
              {item.label}
            </label>
          ))}
        </div>
        {mode === 'raw' && <RawType request={request} onChange={onChange} />}
        {(mode === 'json' || mode === 'urlencoded') && (
          <code className="runner-type-chip">
            {contentTypeHeader(request) || 'application/json'}
          </code>
        )}
      </div>
      {body === undefined ? (
        <p className="runner-muted">This request has no body. Pick a type above to add one.</p>
      ) : body.kind === 'json' ? (
        <JsonBody
          text={body.text}
          {...(bodyHint === undefined ? {} : { hint: bodyHint })}
          onText={(text) => {
            onChange({ ...request, body: { kind: 'json', text } });
          }}
        />
      ) : mode === 'urlencoded' && body.kind === 'text' ? (
        <UrlEncodedBody request={request} text={body.text} rows={rows.form} onChange={onChange} />
      ) : body.kind === 'text' ? (
        <textarea
          className="runner-text"
          aria-label="Raw body"
          spellCheck={false}
          value={body.text}
          onChange={(event) => {
            onChange({ ...request, body: { kind: 'text', text: event.target.value } });
          }}
        />
      ) : body.kind === 'form' ? (
        <MultipartBody request={request} rows={rows.form} onChange={onChange} />
      ) : body.kind === 'file' ? (
        <FileBody
          file={body.file}
          type={contentTypeHeader(request)}
          onFile={(file) => {
            onChange({ ...request, body: { kind: 'file', file } });
          }}
        />
      ) : (
        <GraphqlBody
          request={request}
          body={body}
          onChange={onChange}
          {...(introspect === undefined ? {} : { introspect })}
        />
      )}
    </div>
  );
}

function RawType({ request, onChange }: Pick<BodyEditorProps, 'request' | 'onChange'>) {
  const type = contentTypeHeader(request);
  const known = RAW_TYPES.some((item) => item.type === type);
  return (
    <label className="runner-inline">
      Content type
      <select
        value={type}
        onChange={(event) => {
          onChange({
            ...request,
            headers: withContentType(
              request.headers,
              event.target.value === '' ? null : event.target.value,
            ),
          });
        }}
      >
        {!known && <option value={type}>{type === '' ? 'None' : type}</option>}
        {RAW_TYPES.map((item) => (
          <option key={item.type} value={item.type}>
            {item.label} ({item.type})
          </option>
        ))}
      </select>
    </label>
  );
}

function JsonBody({
  text,
  hint,
  onText,
}: {
  text: string;
  hint?: RunnerBodySchema;
  onText: (text: string) => void;
}) {
  const problem = jsonProblem(text);
  const schema = hint?.schema;
  return (
    <>
      <JsonEditor
        label="JSON body"
        value={text}
        height={320}
        invalid={problem !== null}
        onChange={onText}
        {...(typeof schema === 'object' && schema !== null && !Array.isArray(schema)
          ? { schema: schema as JsonSchema }
          : {})}
      />
      {hint?.endpoint !== undefined && (
        <BodyHint hint={hint} text={text} problem={problem !== null} onText={onText} />
      )}
      {problem === null ? (
        <p className="runner-status-line ok">
          {text.trim() === '' ? 'Empty: nothing is sent.' : 'Valid JSON.'} Bare {'{{variables}}'}{' '}
          are filled in when you send.
        </p>
      ) : (
        <p className="runner-problem" role="alert">
          {problem.message}, line {problem.line}, column {problem.column}.
        </p>
      )}
    </>
  );
}

/** Schema hints (T17.E2): the fields the endpoint takes, what the typed body misses, and a body to start from. */
function BodyHint({
  hint,
  text,
  problem,
  onText,
}: {
  hint: RunnerBodySchema;
  text: string;
  problem: boolean;
  onText: (text: string) => void;
}) {
  const fields = bodyFields(hint.schema);
  const gaps = problem ? undefined : bodyGaps(text, hint.schema);
  const starter = starterBody(hint);
  return (
    <section className="runner-body-hint" aria-label="What this endpoint takes">
      <p className="runner-muted">
        {hint.schema === undefined ? (
          <>
            <code>{hint.endpoint}</code> takes no JSON body.
          </>
        ) : (
          <>
            Body for <code>{hint.endpoint}</code>
            {hint.required === true ? ', which needs one' : ''}.
          </>
        )}
      </p>
      {fields.length > 0 && (
        <ul className="runner-body-fields">
          {fields.map((field) => (
            <li key={field.name} title={field.description}>
              <code>{field.name}</code> <span className="runner-muted">{field.type}</span>
              {field.required && <span className="runner-required"> required</span>}
            </li>
          ))}
        </ul>
      )}
      {gaps?.notObject === true && (
        <p className="runner-problem">This endpoint takes a JSON object.</p>
      )}
      {gaps !== undefined && gaps.missing.length > 0 && (
        <p className="runner-problem">
          Missing {gaps.missing.length === 1 ? 'a required field' : 'required fields'}:{' '}
          {gaps.missing.join(', ')}.
        </p>
      )}
      {gaps !== undefined && gaps.extra.length > 0 && (
        <p className="runner-problem">
          The endpoint doesn’t take {gaps.extra.join(', ')}, so it may answer 400.
        </p>
      )}
      {starter !== undefined && text.trim() === '' && (
        <button
          type="button"
          onClick={() => {
            onText(starter);
          }}
        >
          {hint.example !== undefined ? 'Start from the example' : 'Start with these fields'}
        </button>
      )}
    </section>
  );
}

function UrlEncodedBody({
  request,
  text,
  rows,
  onChange,
}: Pick<BodyEditorProps, 'request' | 'onChange'> & {
  text: string;
  rows: readonly Row[] | undefined;
}) {
  const derived = formRows(decodeForm(text));
  const shown = reconcile(rows, derived);
  const off = shown.filter((row) => !row.enabled).length;
  return (
    <div className="runner-form-split">
      <div>
        <KeyValueTable
          rows={shown}
          createRow={emptyField}
          labels={fieldLabels('Form fields', 'Add field')}
          onChange={(next) => {
            const pairs = next
              .filter((row) => row.enabled && row.key.trim() !== '')
              .map((row) => ({ name: row.key.trim(), value: row.value }));
            onChange(
              {
                ...request,
                headers: withContentType(request.headers, contentTypeHeader(request) || URLENCODED),
                body: { kind: 'text', text: encodeForm(pairs) },
              },
              'form',
              next,
            );
          }}
        />
        <p className="runner-status-line">
          {derived.length} on{off > 0 ? `, ${String(off)} off` : ''}.
        </p>
      </div>
      <aside className="runner-aside" aria-label="Encoded preview">
        <h3 className="runner-section">Encoded preview</h3>
        <pre className="runner-encoded">{text === '' ? ' ' : text}</pre>
        <p className="runner-muted">
          Values are percent-encoded. {'{{variables}}'} stay as written and are filled in, as they
          are, when you send.
        </p>
        <h3 className="runner-section">Rules</h3>
        <dl className="runner-rules">
          <dt>Repeated names</dt>
          <dd>kept, in order</dd>
          <dt>Empty value</dt>
          <dd>sent as name=</dd>
          <dt>Row switched off</dt>
          <dd>left out</dd>
        </dl>
      </aside>
    </div>
  );
}

function MultipartBody({
  request,
  rows,
  onChange,
}: Pick<BodyEditorProps, 'request' | 'onChange'> & { rows: readonly Row[] | undefined }) {
  const fields = request.body?.kind === 'form' ? request.body.fields : [];
  return (
    <>
      <KeyValueTable
        rows={reconcile(rows, formRows(fields))}
        createRow={emptyField}
        labels={fieldLabels('Form fields', 'Add field')}
        onChange={(next) => {
          onChange({ ...request, body: { kind: 'form', fields: fieldsOf(next) } }, 'form', next);
        }}
      />
      <p className="runner-muted">
        Sent as multipart form data. The engine adds the Content-Type header with its boundary. To
        send a file, write “{FILE_NOTE}” as the field’s note and its path inside the backend folder
        as the value, such as fixtures/lamp.png.
      </p>
    </>
  );
}

/** A binary body (R3): the bytes of a file in the backend folder, sent as they are. */
function FileBody({
  file,
  type,
  onFile,
}: {
  file: string;
  type: string;
  onFile: (file: string) => void;
}) {
  const id = useId();
  return (
    <div className="runner-file-body">
      <label htmlFor={id}>File to send</label>
      <input
        id={id}
        className="runner-file-path"
        value={file}
        placeholder="fixtures/lamp.png"
        spellCheck={false}
        onChange={(event) => {
          onFile(event.target.value);
        }}
      />
      <p className="runner-muted">
        A path inside the backend folder, with / between folders. Hidden folders such as .data are
        never sent, and a file is at most 25 MB. Only the engine on your own machine sends files.
      </p>
      <p className="runner-muted">
        {type === ''
          ? 'The Content-Type is read from the file’s bytes. Set a Content-Type header to send another.'
          : `Sent as ${type}, from the Content-Type header.`}
      </p>
    </div>
  );
}

function GraphqlBody({
  request,
  body,
  onChange,
  introspect,
}: Pick<BodyEditorProps, 'request' | 'onChange' | 'introspect'> & { body: RunnerGraphqlBody }) {
  const [schema, setSchema] = useState<RunnerGraphqlSchema | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<RunnerGraphqlBody>) => {
    const next: RunnerGraphqlBody = { ...body, ...change };
    if (next.operationName === '') delete next.operationName;
    onChange({ ...request, body: next });
  };
  const load = async () => {
    if (introspect === undefined) return;
    setLoading(true);
    setError(null);
    try {
      setSchema(await introspect(request));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setLoading(false);
    }
  };
  const problem = variablesProblem(body.variables ?? '');
  const index = useMemo(() => (schema === null ? null : indexSchema(schema)), [schema]);
  const [suggest, setSuggest] = useState<(GraphqlCompletion & { active: number }) | null>(null);
  const query = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const suggestAt = (text: string, cursor: number) => {
    const found = index === null ? null : graphqlCompletions(index, text, cursor);
    setSuggest(found === null ? null : { ...found, active: 0 });
  };
  const accept = (choice: number) => {
    const item = suggest?.items[choice];
    if (suggest === null || item === undefined) return;
    const text = body.query.slice(0, suggest.from) + item.label + body.query.slice(suggest.to);
    const caret = suggest.from + item.label.length;
    set({ query: text });
    setSuggest(null);
    requestAnimationFrame(() => {
      query.current?.setSelectionRange(caret, caret);
    });
  };
  const onQueryKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.ctrlKey && (event.key === ' ' || event.code === 'Space')) {
      event.preventDefault();
      suggestAt(body.query, event.currentTarget.selectionStart);
      return;
    }
    if (suggest === null) return;
    const count = suggest.items.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : count - 1;
      setSuggest({ ...suggest, active: (suggest.active + step) % count });
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      accept(suggest.active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setSuggest(null);
    }
  };
  const operations =
    schema === null
      ? []
      : (['query', 'mutation', 'subscription'] as const).flatMap((kind) =>
          schema.operations[kind].map((name) => ({ kind, name })),
        );
  return (
    <div className="runner-graphql-split">
      <div className="runner-graphql">
        <div className="runner-gql-query">
          <label>
            Query
            <textarea
              ref={query}
              className="runner-text"
              spellCheck={false}
              value={body.query}
              placeholder="query { … }"
              aria-autocomplete={index === null ? undefined : 'list'}
              aria-controls={suggest === null ? undefined : listId}
              aria-activedescendant={
                suggest === null ? undefined : `${listId}-${String(suggest.active)}`
              }
              onKeyDown={onQueryKey}
              onBlur={() => {
                setSuggest(null);
              }}
              onChange={(event) => {
                const text = event.target.value;
                const cursor = event.target.selectionStart;
                set({ query: text });
                // While the list is open it follows the word being typed, and closes on anything else.
                if (suggest !== null) {
                  if (/[_A-Za-z0-9]/.test(text[cursor - 1] ?? '')) suggestAt(text, cursor);
                  else setSuggest(null);
                }
              }}
            />
          </label>
          {suggest !== null && (
            <ul
              className="runner-gql-suggest"
              role="listbox"
              id={listId}
              aria-label="Schema suggestions"
            >
              {suggest.items.map((item, at) => (
                <li
                  key={item.label}
                  id={`${listId}-${String(at)}`}
                  role="option"
                  aria-selected={at === suggest.active}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    accept(at);
                  }}
                >
                  <span className="runner-gql-label">{item.label}</span>
                  <span className="runner-gql-detail">{item.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label>
          Variables (JSON)
          <textarea
            className="runner-text runner-text-short"
            spellCheck={false}
            aria-invalid={problem !== null}
            value={body.variables ?? ''}
            onChange={(event) => {
              set({ variables: event.target.value });
            }}
          />
        </label>
        {problem !== null && (
          <p className="runner-problem" role="alert">
            {problem}
          </p>
        )}
        <label className="runner-inline">
          Operation name
          <input
            value={body.operationName ?? ''}
            placeholder="Only for a query with more than one operation"
            onChange={(event) => {
              set({ operationName: event.target.value });
            }}
          />
        </label>
        <p className="runner-muted">
          A GET sends the query in the URL. Any other method sends it as JSON.
          {index !== null && ' Ctrl+Space suggests fields from the schema.'}
        </p>
      </div>
      {introspect !== undefined && (
        <aside className="runner-aside" aria-label="Schema">
          <div className="runner-aside-head">
            <h3 className="runner-section">Schema</h3>
            {schema !== null && (
              <span className="runner-type-chip ok">{schema.typeCount} types</span>
            )}
            <button
              type="button"
              disabled={loading || request.url.trim() === ''}
              onClick={() => {
                void load();
              }}
            >
              {loading ? 'Loading…' : schema === null ? 'Load schema' : 'Reload'}
            </button>
          </div>
          {error !== null && <p role="alert">{error}</p>}
          {schema === null ? (
            error === null && (
              <p className="runner-muted">
                Load the schema from this URL to see its types and operations. The engine sends the
                introspection query with this request’s headers.
              </p>
            )
          ) : (
            <>
              {operations.length > 0 && (
                <ul className="runner-operations" aria-label="Operations">
                  {operations.map((item) => (
                    <li key={`${item.kind}:${item.name}`}>
                      <span>{item.name}</span>
                      <span className="runner-muted">{item.kind}</span>
                    </li>
                  ))}
                </ul>
              )}
              <pre className="runner-sdl" aria-label="Schema definition">
                {schema.sdl}
              </pre>
            </>
          )}
        </aside>
      )}
    </div>
  );
}
