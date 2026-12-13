import type { CollectionDef, Definition, FieldDef } from '../api/types';
import { formToRow, rowToForm, scalarText } from '../lib/rows';

/** A record as the engine sends it: an `id` and one value per field. */
export type Row = Record<string, unknown>;

/** The record's id as a stable key (ids are numbers or strings). */
export const rowKey = (row: Row): string => scalarText(row.id);

/** What a grid cell shows: plain text, cut at 60 characters. */
export function cellText(value: unknown): string {
  const text = scalarText(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

/** The text a cell editor starts with. Booleans read `true` or `false`; JSON is on one line. */
export function cellDraft(field: FieldDef, row: Row): string {
  if (field.type === 'json') return row[field.name] === undefined || row[field.name] === null ? '' : JSON.stringify(row[field.name]);
  const value = rowToForm([field], row)[field.name];
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return value ?? '';
}

/**
 * The value to save for one edited cell, read the same way as the record form (`formToRow`), or the problem with it.
 * An emptied optional field is sent as `null` so it is cleared.
 */
export function cellValue(field: FieldDef, draft: string): { value: unknown } | { problem: string } {
  const result = formToRow([field], { [field.name]: field.type === 'boolean' ? draft === 'true' : draft }, 'edit');
  const problem = result.problems[field.name];
  if (problem !== undefined) return { problem };
  return { value: result.values[field.name] };
}

/** True when the edited text gives back the same value, so nothing needs saving. */
export function unchanged(field: FieldDef, row: Row, draft: string): boolean {
  return cellDraft(field, row) === draft;
}

/** A copy of a record for Duplicate: its field values without the id, empty values left out. */
export function duplicateValues(fields: readonly FieldDef[], row: Row): Row {
  return Object.fromEntries(fields.filter((field) => row[field.name] !== undefined && row[field.name] !== null).map((field) => [field.name, row[field.name]]));
}

export interface ImportPlan {
  /** The rows to create, keeping only the table's fields. */
  rows: Row[];
  /** The table's fields that appear in the file. */
  columns: string[];
  /** Columns in the file the table has no field for; they are left out. */
  skipped: string[];
}

/**
 * What an imported file would add: its rows trimmed to the table's fields, and the columns that are left out. A CSV
 * file's rows only carry known columns, so its header row is passed as `header`.
 */
export function planImport(fields: readonly FieldDef[], rows: readonly Row[], header: readonly string[] = []): ImportPlan {
  const known = new Set(fields.map((field) => field.name));
  const seen = new Set<string>(header.map((column) => column.trim()).filter((column) => column !== ''));
  for (const row of rows) for (const key of Object.keys(row)) seen.add(key);
  return {
    rows: rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => known.has(key)))),
    columns: fields.map((field) => field.name).filter((name) => seen.has(name)),
    skipped: [...seen].filter((name) => !known.has(name) && name !== 'id'),
  };
}

/**
 * The paths that serve a table (its `crud` endpoints), for the header line. A table's list path stands for its
 * `/:id` paths, so paths with parameters show only when nothing else serves it.
 */
export function servedAt(definition: Definition | undefined, table: string): string[] {
  const paths = [...new Set((definition?.endpoints ?? []).flatMap((endpoint) => (endpoint.type === 'crud' && endpoint.collection === table ? [endpoint.path] : [])))];
  const plain = paths.filter((path) => !path.includes(':'));
  return plain.length > 0 ? plain : paths.slice(0, 1);
}

/** The header line under a table's name, in the design's words. */
export function tableSummary(table: CollectionDef, total: number | undefined, paths: readonly string[]): string {
  const count = total ?? table.rows ?? 0;
  const parts = [`${String(count)} ${count === 1 ? 'record' : 'records'}`];
  if (paths.length > 0) parts.push(`served at ${paths.join(', ')}`);
  parts.push(`${String(table.fields.length)} ${table.fields.length === 1 ? 'field' : 'fields'}`);
  return parts.join(' · ');
}

/** `sort` query value: the field name, with `-` in front for descending. */
export type Sort = Readonly<{ field: string; desc: boolean }> | null;

/** Header click: ascending, then descending, then the engine's own order. */
export function nextSort(current: Sort, field: string): Sort {
  if (current?.field !== field) return { field, desc: false };
  return current.desc ? null : { field, desc: true };
}
