import { useState } from 'react';

import type { DataPage, FieldDef, MediaItem } from '../api/types';
import { useAdminQuery } from '../hooks/lb';
import { formatBytes } from '../lib/format';
import { scalarText } from '../lib/rows';
import { Switch } from '../ui/controls';
import { PickDialog } from '../ui/MediaPicker';
import { Modal } from '../ui/Modal';
import { ErrorNote } from '../ui/bits';
import { relationLabel } from './record';
import type { Row } from './tables';
import { Skeleton } from '../ui/Skeleton';

export interface FieldControlProps {
  backend: string;
  field: FieldDef;
  /** The control's id; the field's label and problem point at it. */
  id: string;
  value: string | boolean | undefined;
  /** A text field shown as a box of several lines (decided from the saved value, so it does not change while typing). */
  multiline: boolean;
  problemId: string | undefined;
  readOnly: boolean;
  onChange: (value: string | boolean) => void;
}

/** Choose one record of the related table, searching its text fields. */
function RelationDialog({ backend, table, onPick, onClose }: Readonly<{ backend: string; table: string; onPick: (id: string) => void; onClose: () => void }>) {
  const [q, setQ] = useState('');
  const page = useAdminQuery<DataPage>(backend, `/data/${encodeURIComponent(table)}?limit=50${q === '' ? '' : `&q=${encodeURIComponent(q)}`}`);
  const rows = page.data?.rows ?? [];
  return (
    <Modal title={`Choose a record of ${table}`} onClose={onClose}>
      <div className="stack">
        <label>
          <span className="sr-only">{`Search ${table}`}</span>
          <input type="search" placeholder="Search text fields" value={q} onChange={(event) => { setQ(event.target.value); }} />
        </label>
        <ErrorNote error={page.error} />
        {page.data === undefined ? (
          <Skeleton label="Reading the records" variant="table" />
        ) : rows.length === 0 ? (
          <p className="muted">{q === '' ? `${table} has no records yet.` : 'No record matches that search.'}</p>
        ) : (
          <ul className="content-pick">
            {rows.map((row) => (
              <li key={scalarText(row.id)}>
                <button type="button" onClick={() => { onPick(scalarText(row.id)); }}>{relationLabel(row, scalarText(row.id))}</button>
              </li>
            ))}
          </ul>
        )}
        {page.data !== undefined && page.data.total > rows.length ? <p className="muted">{`Showing ${String(rows.length)} of ${String(page.data.total)}. Search to find others.`}</p> : null}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}

/** A relation: a chip with the related record's id and first text value, Change… and Clear. */
function RelationField({ backend, field, id, value, readOnly, onChange }: FieldControlProps) {
  const [open, setOpen] = useState(false);
  const table = field.relationTo ?? '';
  const text = typeof value === 'string' ? value.trim() : '';
  const related = useAdminQuery<Row>(backend, `/data/${encodeURIComponent(table)}/${encodeURIComponent(text)}`, { enabled: text !== '' && table !== '' });
  return (
    <div className="content-record-value" role="group" id={id} aria-label={field.name}>
      {text === '' ? (
        <span className="muted">None</span>
      ) : (
        <span className="content-chip">{related.isError ? `${text} · missing from ${table}` : relationLabel(related.data, text)}</span>
      )}
      {readOnly ? null : (
        <span className="content-record-links">
          <button type="button" className="ghost" aria-label={`${text === '' ? 'Choose' : 'Change'} ${field.name}`} onClick={() => { setOpen(true); }}>{text === '' ? 'choose' : 'change'}</button>
          {text === '' ? null : <button type="button" className="ghost" aria-label={`Clear ${field.name}`} onClick={() => { onChange(''); }}>clear</button>}
        </span>
      )}
      {open ? <RelationDialog backend={backend} table={table} onClose={() => { setOpen(false); }} onPick={(picked) => { onChange(picked); setOpen(false); }} /> : null}
    </div>
  );
}

/** A file from the Media library: its name and size, Change… and Clear. */
function MediaField({ backend, field, id, value, readOnly, onChange }: FieldControlProps) {
  const [open, setOpen] = useState(false);
  const text = typeof value === 'string' ? value : '';
  const chosen = useAdminQuery<MediaItem>(backend, `/media/${encodeURIComponent(text)}`, { enabled: text !== '' });
  return (
    <div className="content-record-value" role="group" id={id} aria-label={field.name}>
      {text === '' ? (
        <span className="muted">No file</span>
      ) : chosen.data === undefined ? (
        <span className="muted">{chosen.isError ? 'This file is missing from Media.' : 'Reading the file…'}</span>
      ) : (
        <>
          <span className="mono content-record-file">{chosen.data.originalName}</span>
          <span className="content-record-suffix">{formatBytes(chosen.data.size)}</span>
        </>
      )}
      {readOnly ? null : (
        <span className="content-record-links">
          <button type="button" className="ghost" aria-label={`${text === '' ? 'Choose' : 'Change'} ${field.name}`} onClick={() => { setOpen(true); }}>{text === '' ? 'choose' : 'change'}</button>
          {text === '' ? null : <button type="button" className="ghost" aria-label={`Clear ${field.name}`} onClick={() => { onChange(''); }}>clear</button>}
        </span>
      )}
      {open ? <PickDialog backend={backend} onClose={() => { setOpen(false); }} onPick={(item: MediaItem) => { onChange(item.id); setOpen(false); }} /> : null}
    </div>
  );
}

/** The control for one field of the record editor, by the field's type. */
export function FieldControl(props: FieldControlProps) {
  const { field, id, value, multiline, problemId, readOnly, onChange } = props;
  const text = typeof value === 'string' ? value : '';
  const common = { id, 'aria-invalid': problemId === undefined ? undefined : true, 'aria-describedby': problemId, ...(field.required === true ? { 'aria-required': true } : {}) };
  switch (field.type) {
    case 'boolean':
      return (
        <Switch id={id} describedBy={problemId} checked={value === true} disabled={readOnly} onChange={onChange} />
      );
    case 'enum':
      return (
        <select {...common} value={text} disabled={readOnly} onChange={(event) => { onChange(event.target.value); }}>
          {field.required === true && text !== '' ? null : <option value="">(none)</option>}
          {(field.enumValues ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      );
    case 'json':
      return <textarea {...common} className="content-record-json" rows={4} spellCheck={false} value={text} readOnly={readOnly} onChange={(event) => { onChange(event.target.value); }} />;
    case 'relation':
      return <RelationField {...props} />;
    case 'media':
      return <MediaField {...props} />;
    case 'string':
      if (multiline) return <textarea {...common} rows={3} value={text} readOnly={readOnly} onChange={(event) => { onChange(event.target.value); }} />;
      return <input {...common} value={text} readOnly={readOnly} onChange={(event) => { onChange(event.target.value); }} />;
    case 'number':
      return <input {...common} className="mono" inputMode="decimal" value={text} readOnly={readOnly} onChange={(event) => { onChange(event.target.value); }} />;
    case 'date':
      return <input {...common} className="mono" placeholder="2026-11-17T10:00:00Z" spellCheck={false} value={text} readOnly={readOnly} onChange={(event) => { onChange(event.target.value); }} />;
  }
}
