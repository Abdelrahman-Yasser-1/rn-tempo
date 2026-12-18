import { fieldLabel } from '../lib/content';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { AdminError, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { CollectionDef } from '../api/types';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { changedFields, changedNote, fieldProblem, isLongText, recordForm, recordValues, typeLabel, type RecordForm } from './record';
import { FieldControl } from './RecordFields';
import { rowKey, type Row } from './tables';

export interface RecordEditorProps {
  backend: string;
  table: CollectionDef;
  /** The record to edit, or `null` for a new one. */
  row: Row | null;
  canWrite: boolean;
  /** Moves to the record above (-1) or below (1) in the grid; left out at that end. */
  onStep: { up?: () => void; down?: () => void };
  /** The fields that differ from the saved record, each time they change. */
  onChanged: (names: readonly string[]) => void;
  /** After a save: the record as the engine now has it, the record before (or `null` when new), and what changed. */
  onSaved: (saved: Row, before: Row | null, changed: readonly string[]) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** The engine's answer to a create or a change is the record; an empty answer keeps what was sent. */
const asRow = (value: unknown, fallback: Row): Row => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Row) : fallback);

/**
 * D3: one record beside the grid, a control for every field type, Save (⌘S) and Revert, and Delete. Viewers see the
 * same fields, read only.
 */
export function RecordEditor({ backend, table, row, canWrite, onStep, onChanged, onSaved, onDelete, onClose }: RecordEditorProps) {
  const api = useApi();
  const base = useId();
  const isNew = row === null;
  const key = row === null ? '' : rowKey(row);
  const [current, setCurrent] = useState<Row | null>(row);
  const [saved, setSaved] = useState<RecordForm>(() => recordForm(table.fields, row));
  const [form, setForm] = useState<RecordForm>(saved);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [refused, setRefused] = useState<string | null>(null);
  const first = useRef<HTMLDivElement>(null);
  const changed = changedFields(table.fields, saved, form);
  const readOnly = !canWrite;

  const report = useRef(onChanged);
  useEffect(() => { report.current = onChanged; });
  const changedKey = changed.join(',');
  useEffect(() => { report.current(changedKey === '' ? [] : changedKey.split(',')); }, [changedKey]);
  useEffect(() => {
    if (isNew) first.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
  }, [isNew]);

  const save = useMutation({
    mutationFn: async () => {
      const read = recordValues(table.fields, saved, form, isNew);
      setProblems(read.problems);
      setRefused(null);
      if (Object.keys(read.problems).length > 0) return null;
      const path = `/data/${encodeURIComponent(table.name)}`;
      const answer = isNew ? await adminSend(api, backend, 'POST', path, read.values) : await adminSend(api, backend, 'PATCH', `${path}/${encodeURIComponent(key)}`, read.values);
      return { record: asRow(answer, { ...current, ...read.values }), names: Object.keys(read.values) };
    },
    onSuccess: (result) => {
      if (result === null) return;
      const before = current;
      setCurrent(result.record);
      const next = recordForm(table.fields, result.record);
      setSaved(next);
      setForm(next);
      onSaved(result.record, before, result.names);
    },
    onError: (failure) => {
      const named = failure instanceof AdminError ? fieldProblem(table.fields, failure.message) : null;
      if (named === null) setRefused(errorMessage(failure));
      else setProblems({ [named.field]: named.problem });
    },
  });
  const canSave = canWrite && !save.isPending && (isNew || changed.length > 0);
  const revert = () => { setForm(saved); setProblems({}); setRefused(null); };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="alertdialog"]') !== null) return;
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (canSave) save.mutate();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      const step = event.key === 'ArrowUp' ? onStep.up : onStep.down;
      if (step !== undefined) { event.preventDefault(); step(); }
    }
  };

  const title = isNew ? `New record in ${table.name}` : `Record ${key} of ${table.name}`;
  return (
    <aside className="content-record" aria-label={title} onKeyDown={onKeyDown}>
      <div className="content-record-head">
        {/* On the narrow sheet a labelled Back stands in for the ✕ (UX-12). */}
        <button type="button" className="ghost content-back" aria-label={`Back to ${table.name}`} onClick={onClose}>‹ Back</button>
        <h3 className={isNew ? undefined : 'mono'}>{isNew ? 'New record' : key}</h3>
        <span className="grow" />
        {isNew ? null : (
          <>
            <button type="button" className="ghost content-icon" aria-label="Previous record" aria-keyshortcuts="Alt+ArrowUp" disabled={onStep.up === undefined} onClick={onStep.up}>↑</button>
            <button type="button" className="ghost content-icon" aria-label="Next record" aria-keyshortcuts="Alt+ArrowDown" disabled={onStep.down === undefined} onClick={onStep.down}>↓</button>
          </>
        )}
        <button type="button" className="ghost content-icon content-close" aria-label={isNew ? 'Close the new record' : `Close record ${key}`} aria-keyshortcuts="Escape" onClick={onClose}>✕</button>
      </div>
      <div ref={first} className="content-record-body">
        {readOnly ? <p className="muted content-record-note">You can read this record. Editors and owners can change it.</p> : null}
        {table.fields.map((field) => {
          const id = `${base}-${field.name}`;
          const problem = problems[field.name];
          const problemId = problem === undefined ? undefined : `${id}-problem`;
          const required = field.required === true;
          const label = fieldLabel(field.name, typeLabel(field, saved[field.name]));
          const mark = required ? <span aria-hidden="true"> *</span> : null;
          const labelled = field.type === 'relation' || field.type === 'media';
          return (
            <div key={field.name} className={field.type === 'boolean' ? 'content-record-field inline' : 'content-record-field'}>
              {labelled ? <span className="content-record-label">{label}{mark}</span> : <label className="content-record-label" htmlFor={id}>{label}{mark}</label>}
              <FieldControl
                backend={backend}
                field={field}
                id={id}
                value={form[field.name]}
                multiline={isLongText(saved[field.name])}
                problemId={problemId}
                readOnly={readOnly}
                onChange={(value) => {
                  setForm((now) => ({ ...now, [field.name]: value }));
                  if (problem !== undefined) setProblems((now) => Object.fromEntries(Object.entries(now).filter(([name]) => name !== field.name)));
                }}
              />
              {problem === undefined ? null : <span id={problemId} className="error content-record-problem">{problem}</span>}
            </div>
          );
        })}
        <ErrorNote error={refused} />
      </div>
      {readOnly ? null : (
        <div className="content-record-foot">
          <button type="button" className="primary" aria-keyshortcuts="Meta+S" disabled={!canSave} onClick={() => { save.mutate(); }}>{isNew ? 'Add record' : 'Save'}</button>
          {isNew ? null : <button type="button" className="ghost" disabled={changed.length === 0 || save.isPending} onClick={revert}>Revert</button>}
          {isNew ? null : <button type="button" className="ghost bad" onClick={onDelete}>Delete…</button>}
          <span className="muted content-record-changed" role="status">{isNew ? '' : changed.length === 0 ? 'No changes' : changedNote(changed.length)}</span>
        </div>
      )}
    </aside>
  );
}
