import type { RunnerRequest } from '../api/admin-api.gen';
import { KeyValueTable, type KeyValueLabels } from '../components/KeyValueTable';

import { modeLabel } from './body';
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
