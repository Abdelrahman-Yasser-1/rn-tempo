import type { RunnerBody, RunnerFormField, RunnerRequest } from '../api/admin-api.gen';
import { KeyValueTable, type KeyValueLabels } from '../components/KeyValueTable';
import { JsonEditor } from '../ui/JsonEditor';
import {
  BODY_KINDS,
  bodyAs,
  emptyRow,
  headerRows,
  headersOf,
  paramsOf,
  reconcile,
  withParams,
  type BodyKind,
  type Row,
  type RowTable,
} from './model';

export const SECTIONS = ['params', 'headers', 'body'] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_NAMES: Record<Section, string> = {
  params: 'Params',
  headers: 'Headers',
  body: 'Body',
};

const labels = (what: string): KeyValueLabels => ({
  table: what,
  enabled: 'On',
  key: what === 'Form fields' ? 'Field' : 'Name',
  value: 'Value',
  description: 'Note',
  add: `Add ${what === 'Headers' ? 'header' : what === 'Form fields' ? 'field' : 'parameter'}`,
  rowMenu: 'Row actions',
  delete: 'Delete',
  bulk: 'Bulk edit',
  bulkInput: `${what}, one per line as name: value`,
});

/** The count beside a section name in the list (R1). */
export function sectionCount(section: Section, request: RunnerRequest): string {
  if (section === 'params') return String(paramsOf(request.url).length);
  if (section === 'headers') return String(request.headers.length);
  const body = request.body;
  return body === undefined ? '' : (BODY_KINDS.find((kind) => kind.id === body.kind)?.label ?? '');
}

export type SectionProps = Readonly<{
  request: RunnerRequest;
  rows: Readonly<Partial<Record<RowTable, readonly Row[]>>>;
  /** A change to the request, with the table rows that produced it. */
  onChange: (request: RunnerRequest, table?: RowTable, rows?: readonly Row[]) => void;
}>;

/** Query parameters as rows. Editing a row rewrites the URL, and typing a query in the URL fills the rows (R2). */
export function ParamsSection({ request, rows, onChange }: SectionProps) {
  return (
    <KeyValueTable
      rows={reconcile(rows.params, paramsOf(request.url))}
      createRow={emptyRow}
      labels={labels('Query parameters')}
      onChange={(next) => {
        onChange({ ...request, url: withParams(request.url, next) }, 'params', next);
      }}
    />
  );
}

export function HeadersSection({ request, rows, onChange }: SectionProps) {
  return (
    <KeyValueTable
      rows={reconcile(rows.headers, headerRows(request.headers))}
      createRow={emptyRow}
      labels={labels('Headers')}
      onChange={(next) => {
        onChange({ ...request, headers: headersOf(next) }, 'headers', next);
      }}
    />
  );
}

/** A file field keeps its path as the value and this note; the engine does not send files yet and says so. */
const FILE_NOTE = 'file';

const fieldRows = (fields: readonly RunnerFormField[]): Row[] =>
  fields.map((field, index) => ({
    id: `f${String(index)}`,
    enabled: true,
    key: field.name,
    value: 'value' in field ? field.value : field.file,
    description: 'file' in field ? FILE_NOTE : '',
  }));

const fieldsOf = (rows: readonly Row[]): RunnerFormField[] =>
  rows
    .filter((row) => row.enabled && row.key.trim() !== '')
    .map((row) =>
      row.description === FILE_NOTE
        ? { name: row.key, file: row.value }
        : { name: row.key, value: row.value },
    );

/** The body: none, JSON or text in the code editor, form fields as rows, or a GraphQL query with its variables. */
export function BodySection({ request, rows, onChange }: SectionProps) {
  const body = request.body;
  const kind: BodyKind = body?.kind ?? 'none';
  const set = (next: RunnerBody | undefined, formRows?: readonly Row[]) => {
    const rest: RunnerRequest = {
      method: request.method,
      url: request.url,
      headers: request.headers,
    };
    onChange(
      next === undefined ? rest : { ...rest, body: next },
      formRows === undefined ? undefined : 'form',
      formRows,
    );
  };
  return (
    <div className="runner-body">
      <div className="runner-body-kinds" role="radiogroup" aria-label="Body type">
        {BODY_KINDS.map((item) => (
          <label key={item.id}>
            <input
              type="radio"
              name="runner-body-kind"
              checked={kind === item.id}
              onChange={() => {
                set(bodyAs(item.id, body));
              }}
            />
            {item.label}
          </label>
        ))}
      </div>
      {body === undefined ? (
        <p className="runner-muted">This request has no body.</p>
      ) : body.kind === 'json' ? (
        <JsonEditor
          label="JSON body"
          value={body.text}
          height={320}
          onChange={(text) => {
            set({ kind: 'json', text });
          }}
        />
      ) : body.kind === 'text' ? (
        <textarea
          className="runner-text"
          aria-label="Text body"
          spellCheck={false}
          value={body.text}
          onChange={(event) => {
            set({ kind: 'text', text: event.target.value });
          }}
        />
      ) : body.kind === 'form' ? (
        <>
          <KeyValueTable
            rows={reconcile(rows.form, fieldRows(body.fields))}
            createRow={emptyRow}
            labels={labels('Form fields')}
            onChange={(next) => {
              set({ kind: 'form', fields: fieldsOf(next) }, next);
            }}
          />
          <p className="runner-muted">
            Sent as multipart form data. For a URL-encoded body, use Text with a Content-Type
            header.
          </p>
        </>
      ) : (
        <div className="runner-graphql">
          <label>
            Query
            <textarea
              className="runner-text"
              spellCheck={false}
              value={body.query}
              onChange={(event) => {
                set({ ...body, query: event.target.value });
              }}
            />
          </label>
          <label>
            Variables (JSON)
            <textarea
              className="runner-text"
              spellCheck={false}
              value={body.variables ?? ''}
              onChange={(event) => {
                set({ ...body, variables: event.target.value });
              }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
