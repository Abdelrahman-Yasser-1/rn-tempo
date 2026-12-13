import type { FieldDef } from '../api/types';
import { blankRow, formToRow, rowToForm, scalarText, type RowForm } from '../lib/rows';
import type { Row } from './tables';

/** The record editor's form: one text (or a tick for booleans) per field, as `lib/rows` reads and writes it. */
export type RecordForm = RowForm;

/** The engine's date rule (engine/src/values.ts `ISO_DATE`): a day, with an optional time and zone. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/** A string value this long, or with a line break, is edited in a box of several lines. */
const LONG_TEXT = 80;

/** The form a record starts with: its values, or the fields' defaults for a new record. */
export function recordForm(fields: readonly FieldDef[], row: Row | null): RecordForm {
  return row === null ? blankRow([...fields]) : rowToForm([...fields], row);
}

/** True when a string field's value reads better in a box of several lines. */
export const isLongText = (value: string | boolean | undefined): boolean => typeof value === 'string' && (value.includes('\n') || value.length > LONG_TEXT);

/** The type a field shows under its name, in the design's words. */
export function typeLabel(field: FieldDef, value: string | boolean | undefined): string {
  switch (field.type) {
    case 'string':
      return isLongText(value) ? 'long text' : 'text';
    case 'json':
      return 'JSON';
    case 'media':
      return 'file';
    case 'date':
      return 'date and time';
    default:
      return field.type;
  }
}

/** The names of the fields whose text differs from the saved form, in field order. */
export function changedFields(fields: readonly FieldDef[], saved: RecordForm, form: RecordForm): string[] {
  return fields.filter((field) => saved[field.name] !== form[field.name]).map((field) => field.name);
}

export interface RecordValues {
  /** What to send: every field for a new record, only the changed ones for a saved record. */
  values: Row;
  /** Field name to the problem with its value, in the engine's words where the engine has a rule. */
  problems: Record<string, string>;
}

/**
 * Reads the form for Save. A new record sends every filled field (POST); a saved one sends only the fields that
 * changed (PATCH), with an emptied field as `null`. Numbers, JSON, dates and required fields are checked here so the
 * problem shows beside the field before anything is sent.
 */
export function recordValues(fields: readonly FieldDef[], saved: RecordForm, form: RecordForm, isNew: boolean): RecordValues {
  const names = isNew ? fields.map((field) => field.name) : changedFields(fields, saved, form);
  const picked = fields.filter((field) => names.includes(field.name));
  const result = formToRow(picked, form, isNew ? 'create' : 'edit');
  const problems = { ...result.problems };
  for (const field of picked) {
    const value = result.values[field.name];
    if (field.type === 'date' && typeof value === 'string' && (!ISO_DATE.test(value.trim()) || Number.isNaN(Date.parse(value.trim())))) {
      problems[field.name] = 'Must be a date like 2026-11-17 or 2026-11-17T10:00:00Z.';
    }
    if (field.type === 'relation' && typeof value === 'number' && (!Number.isInteger(value) || value <= 0)) problems[field.name] = 'Must be the id of a record.';
  }
  return { values: result.values, problems };
}

/** The saved values of the given fields, to put back when a save is undone. Missing values come back as `null`. */
export function previousValues(row: Row, names: readonly string[]): Row {
  return Object.fromEntries(names.map((name) => [name, row[name] ?? null]));
}

/**
 * The engine names a refused field as `body.<field>: <problem>`. Returns that field and problem when the field is one
 * of the table's, so the message shows beside it; otherwise the message stays general.
 */
export function fieldProblem(fields: readonly FieldDef[], message: string): { field: string; problem: string } | null {
  const match = /^body\.([A-Za-z_][\w]*): (.+)$/s.exec(message);
  if (match === null) return null;
  const [, field = '', problem = ''] = match;
  return fields.some((item) => item.name === field) ? { field, problem } : null;
}

/** How a related record reads in its chip: its id and the first text value it has. */
export function relationLabel(row: Row | undefined, id: string): string {
  if (row === undefined) return id;
  const text = Object.entries(row).find(([key, value]) => key !== 'id' && typeof value === 'string' && value.trim() !== '');
  return text === undefined ? scalarText(row.id) : `${scalarText(row.id)} · ${String(text[1])}`;
}

/** `1 field changed`, `3 fields changed`. */
export const changedNote = (count: number): string => `${String(count)} ${count === 1 ? 'field' : 'fields'} changed`;
