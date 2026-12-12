import type { RunnerRequest } from '../api/admin-api.gen';
import { KeyValueTable, type KeyValueLabels } from '../components/KeyValueTable';

import { authLabel, type AuthState } from './auth';
import { modeLabel } from './body';
import { automaticHeaders, headerReport, HEADER_PRESETS, sortedRows, withPreset } from './headers';
import {
  emptyRow,
  headerRows,
  headersOf,
  paramsOf,
  reconcile,
  withParams,
  type Row,
  type RowTable,
} from './model';

export const SECTIONS = ['params', 'auth', 'headers', 'body', 'tests', 'settings'] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_NAMES: Record<Section, string> = {
  params: 'Params',
  auth: 'Authorization',
  headers: 'Headers',
  body: 'Body',
  tests: 'Tests',
  settings: 'Settings',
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
export function sectionCount(
  section: Section,
  request: RunnerRequest,
  auth: AuthState,
  tests = 0,
  settings = 0,
): string {
  if (section === 'tests') return String(tests);
  if (section === 'settings') return String(settings);
  if (section === 'params') return String(paramsOf(request.url).length);
  if (section === 'auth') return authLabel(auth);
  if (section === 'headers') return String(request.headers.length);
  return modeLabel(request);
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

const plural = (count: number, one: string): string =>
  `${String(count)} ${one}${count === 1 ? '' : 's'}`;

/** The headers (R5): the table, what it would send, and the headers that need no row. */
export function HeadersSection({ request, rows, onChange }: SectionProps) {
  const shown = reconcile(rows.headers, headerRows(request.headers));
  const report = headerReport(shown);
  const change = (next: readonly Row[]) => {
    onChange({ ...request, headers: headersOf(next) }, 'headers', next);
  };
  const problems = [
    ...report.duplicates.map(
      (name) =>
        `${name} is sent more than once. The server may read only one of them; switch one off or remove it.`,
    ),
    ...report.invalid.map(
      (name) => `“${name}” is not a header name: use letters, digits and - (no spaces or colons).`,
    ),
    ...(report.unnamed > 0
      ? [`${plural(report.unnamed, 'row')} with a value but no name, so not sent.`]
      : []),
  ];
  return (
    <div className="runner-graphql-split">
      <div>
        <div className="runner-body-bar">
          <span className={problems.length === 0 ? 'runner-type-chip ok' : 'runner-type-chip'}>
            {plural(report.sent, 'header')}
            {report.duplicates.length > 0
              ? ` · ${plural(report.duplicates.length, 'duplicate')}`
              : ''}
          </span>
          <button
            type="button"
            disabled={shown.length < 2}
            onClick={() => {
              change(sortedRows(shown));
            }}
          >
            Sort A to Z
          </button>
        </div>
        <KeyValueTable
          rows={shown}
          createRow={emptyRow}
          labels={labels('Headers')}
          onChange={change}
        />
        {problems.length > 0 && (
          <ul className="runner-problem runner-problems" role="alert">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
      </div>
      <aside className="runner-aside" aria-label="Header presets">
        <h3 className="runner-section">Presets</h3>
        <ul className="runner-presets">
          {HEADER_PRESETS.map((preset) => (
            <li key={preset.id}>
              <button
                type="button"
                onClick={() => {
                  onChange({ ...request, headers: withPreset(request.headers, preset) });
                }}
              >
                <strong>{preset.name}</strong>
                <span>{preset.headers.map((header) => header.name).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="runner-muted">A preset adds the headers that are not set yet.</p>
        <h3 className="runner-section">Added when sent</h3>
        <ul className="runner-rules-list">
          {automaticHeaders(request).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="runner-muted">The engine adds these itself, so they need no row here.</p>
      </aside>
    </div>
  );
}
