import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { GenerateRowsResult } from '../api/admin-api.gen';
import type { FieldDef } from '../api/types';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { Modal } from '../ui/Modal';
import { cellText, cellValue, type ImportPlan } from './tables';

/** A name, then an empty table; its fields are added next. */
export function NewTableDialog({ backend, onClose, onCreated }: Readonly<{ backend: string; onClose: () => void; onCreated: (name: string) => void }>) {
  const api = useApi();
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => adminSend(api, backend, 'POST', '/collections', { name: name.trim(), fields: [] }),
    onSuccess: () => { onCreated(name.trim()); },
  });
  return (
    <Modal title="New table" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
        <label>
          Name
          <input value={name} placeholder="products" onChange={(event) => { setName(event.target.value); }} />
        </label>
        <p className="muted">Start with a lowercase letter, then letters, digits or _. You add its fields next.</p>
        <ErrorNote error={create.error === null ? null : errorMessage(create.error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={name.trim() === '' || create.isPending}>Create table</button>
        </div>
      </form>
    </Modal>
  );
}

/** The value control for one field: a list for booleans and enums, text for the rest. */
function ValueInput({ field, value, onChange }: Readonly<{ field: FieldDef; value: string; onChange: (text: string) => void }>) {
  if (field.type === 'boolean' || field.type === 'enum') {
    const options = field.type === 'boolean' ? ['true', 'false'] : ['', ...(field.enumValues ?? [])];
    return (
      <select value={value} onChange={(event) => { onChange(event.target.value); }}>
        {options.map((option) => <option key={option} value={option}>{option === '' ? '(none)' : option}</option>)}
      </select>
    );
  }
  return <input value={value} onChange={(event) => { onChange(event.target.value); }} />;
}

/** Set field…: one value for one field on every selected record. */
export function SetFieldDialog({ fields, count, busy, error, onClose, onApply }: Readonly<{ fields: readonly FieldDef[]; count: number; busy: boolean; error: unknown; onClose: () => void; onApply: (field: FieldDef, value: unknown) => void }>) {
  const [name, setName] = useState(fields[0]?.name ?? '');
  const field = fields.find((item) => item.name === name);
  const [value, setValue] = useState(field?.type === 'boolean' ? 'true' : '');
  const [problem, setProblem] = useState<string | null>(null);
  const records = `${String(count)} ${count === 1 ? 'record' : 'records'}`;
  return (
    <Modal title={`Set a field on ${records}`} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (field === undefined) return;
          const read = cellValue(field, value);
          if ('problem' in read) setProblem(read.problem);
          else onApply(field, read.value);
        }}
      >
        <label>
          Field
          <select value={name} onChange={(event) => { const next = fields.find((item) => item.name === event.target.value); setName(event.target.value); setValue(next?.type === 'boolean' ? 'true' : ''); setProblem(null); }}>
            {fields.map((item) => <option key={item.name}>{item.name}</option>)}
          </select>
        </label>
        {field === undefined ? null : (
          <label>
            Value
            <ValueInput field={field} value={value} onChange={(text) => { setValue(text); setProblem(null); }} />
          </label>
        )}
        {problem === null ? null : <span className="error">{problem}</span>}
        <ErrorNote error={error === null ? null : errorMessage(error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={busy || field === undefined}>{`Set ${name} on ${records}`}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Import preview: how many records a file adds, its first rows, and the columns the table has no field for. */
export function ImportPreviewDialog({ table, fileName, plan, busy, error, onClose, onImport }: Readonly<{ table: string; fileName: string; plan: ImportPlan; busy: boolean; error: unknown; onClose: () => void; onImport: () => void }>) {
  const count = plan.rows.length;
  const records = `${String(count)} ${count === 1 ? 'record' : 'records'}`;
  const nothing = count === 0 || plan.columns.length === 0;
  return (
    <Modal title={`Import into ${table}`} onClose={onClose} wide>
      <div className="stack">
        <p>
          {records} from <strong>{fileName}</strong>.
        </p>
        {plan.columns.length === 0 ? (
          <p className="error">None of the file's columns match a field of {table}.</p>
        ) : (
          <table className="table">
            <caption className="sr-only">The first records in the file</caption>
            <thead>
              <tr>{plan.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
            </thead>
            <tbody>
              {plan.rows.slice(0, 5).map((row, index) => (
                // The file's rows have no ids yet; their place in the file is their identity here.
                <tr key={index}>{plan.columns.map((column) => <td key={column}>{cellText(row[column])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        )}
        {count > 5 ? <p className="muted">And {count - 5} more.</p> : null}
        {plan.skipped.length > 0 ? <p className="muted">{`${table} has no field for these columns, so they are left out: ${plan.skipped.join(', ')}.`}</p> : null}
        <ErrorNote error={error === null ? null : errorMessage(error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" disabled={busy || nothing} onClick={onImport}>{`Import ${records}`}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Generate rows (M21): a count from 1 to 1000 and an optional seed; the same seed makes the same rows again. */
export function GenerateRowsDialog({ table, busy, error, onClose, onGenerate }: Readonly<{ table: string; busy: boolean; error: unknown; onClose: () => void; onGenerate: (input: { count: number; seed?: string }) => void }>) {
  const [count, setCount] = useState('20');
  const [seed, setSeed] = useState('');
  const amount = Number(count);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 1000;
  return (
    <Modal title={`Generate rows for ${table}`} onClose={onClose}>
      <form
        className="stack"
        aria-label={`Generate rows for ${table}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && !busy) onGenerate({ count: amount, ...(seed.trim() === '' ? {} : { seed: seed.trim() }) });
        }}
      >
        <p className="muted">Adds made-up records that fit each field of {table}. Fields with a rule, such as an enum or a unique value, are respected.</p>
        <label className="stack tight">
          How many rows (1 to 1000)
          <input type="number" min={1} max={1000} step={1} inputMode="numeric" value={count} aria-invalid={!valid} disabled={busy} onChange={(event) => { setCount(event.target.value); }} />
        </label>
        <label className="stack tight">
          Seed (optional)
          <input value={seed} placeholder="Leave empty for a new one" autoComplete="off" disabled={busy} onChange={(event) => { setSeed(event.target.value); }} />
        </label>
        <p className="muted">The same seed on the same fields gives the same rows.</p>
        <ErrorNote error={error === null ? null : errorMessage(error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={!valid || busy}>{busy ? 'Generating…' : 'Generate'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** What the engine answered, as one sentence for the table's status line. */
export function generatedNote(result: GenerateRowsResult): string {
  return `Generated ${String(result.created)} ${result.created === 1 ? 'row' : 'rows'}. Seed ${result.seed} makes them again.`;
}
