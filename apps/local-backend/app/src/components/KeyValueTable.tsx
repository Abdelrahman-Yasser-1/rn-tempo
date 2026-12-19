import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { ContextMenu, menuPosition } from './ContextMenu';
import type { MenuPosition } from './ContextMenu';
import { Checkbox } from '../ui/controls';
import './key-value.css';

export type KeyValueRow = Readonly<{ id: string; enabled: boolean; key: string; value: string; description: string }>;
export type KeyValueLabels = Readonly<{
  table: string; enabled: string; key: string; value: string; description: string;
  add: string; rowMenu: string; delete: string; bulk: string; bulkInput: string;
}>;
export type KeyValueTableProps = Readonly<{
  rows: readonly KeyValueRow[]; onChange: (rows: readonly KeyValueRow[]) => void;
  /** Supplies a new unique stable ID on every call, including bulk insertion. */
  createRow: () => KeyValueRow; labels: KeyValueLabels;
  renderValueHighlight?: (value: string, row: KeyValueRow) => ReactNode;
  /** Only the name and value columns, for lists that keep neither an on switch nor a note (such as response headers). */
  compact?: boolean;
}>;
export function KeyValueTable({ rows, onChange, createRow, labels, renderValueHighlight, compact = false }: KeyValueTableProps) {
  const id = useId();
  const [bulk, setBulk] = useState(false); const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState<Readonly<{ id: string; position: MenuPosition; trigger: HTMLElement }> | null>(null);
  const root = useRef<HTMLDivElement>(null); const add = useRef<HTMLButtonElement>(null); const pendingFocus = useRef<string | null>(null);
  const bulkInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (pendingFocus.current !== null) {
      const field = [...(root.current?.querySelectorAll<HTMLInputElement>('[data-row-key]') ?? [])].find((input) => input.dataset.rowKey === pendingFocus.current);
      if (field) { field.focus(); pendingFocus.current = null; }
    }
  }, [rows]);
  useEffect(() => { if (bulk) bulkInput.current?.focus(); }, [bulk]);
  const update = (row: KeyValueRow, change: Partial<KeyValueRow>) => { onChange(rows.map((item) => item.id === row.id ? { ...item, ...change } : item)); };
  const toggleBulk = () => {
    if (!bulk) setDraft(rows.map((row) => `${row.key}: ${row.value}`).join('\n'));
    else {
      const available = [...rows];
      const next = draft.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
        const colon = line.indexOf(':');
        const key = (colon < 0 ? line : line.slice(0, colon)).trim();
        const value = colon < 0 ? '' : line.slice(colon + 1).trimStart();
        const index = available.findIndex((row) => row.key === key);
        const existing = index < 0 ? createRow() : available.splice(index, 1)[0] ?? createRow();
        return { ...existing, key, value };
      });
      onChange(next);
    }
    setBulk(!bulk);
  };
  // One short word each, so the headers stay on one line at any width; the long names are their accessible names (M7).
  const headers: readonly (readonly [string, string])[] = compact
    ? [['Name', labels.key], ['Value', labels.value], ['', labels.rowMenu]]
    : [['On', labels.enabled], ['Name', labels.key], ['Value', labels.value], ['Note', labels.description], ['', labels.rowMenu]];
  return <div ref={root} className="md-key-value">
    <button type="button" aria-pressed={bulk} aria-controls={`${id}-fields`} onClick={toggleBulk}>{labels.bulk}</button>
    <div id={`${id}-fields`}>{bulk ? <textarea ref={bulkInput} aria-label={labels.bulkInput} value={draft} onChange={(event) => { setDraft(event.target.value); }} /> :
      <table aria-label={labels.table}><thead><tr>{headers.map(([short, long], index) => <th scope="col" key={index} aria-label={long}>{short}</th>)}</tr></thead><tbody>
        {rows.map((row, index) => <tr key={row.id}>
          {compact ? null : <td><Checkbox aria-label={`${labels.enabled} ${index + 1}`} checked={row.enabled} onChange={(event) => { update(row, { enabled: event.target.checked }); }} /></td>}
          <td><input data-row-key={row.id} aria-label={`${labels.key} ${index + 1}`} value={row.key} onChange={(event) => { update(row, { key: event.target.value }); }} /></td>
          <td><input aria-label={`${labels.value} ${index + 1}`} value={row.value} onChange={(event) => { update(row, { value: event.target.value }); }} />{renderValueHighlight?.(row.value, row)}</td>
          {compact ? null : <td><input aria-label={`${labels.description} ${index + 1}`} value={row.description} onChange={(event) => { update(row, { description: event.target.value }); }} /></td>}
          <td><button type="button" aria-label={`${labels.rowMenu} ${index + 1}`} aria-haspopup="menu" aria-expanded={menu?.id === row.id} onClick={(event) => { setMenu({ id: row.id, trigger: event.currentTarget, position: menuPosition(event.currentTarget) }); }}><span aria-hidden="true">⋯</span></button></td>
        </tr>)}
      </tbody></table>}</div>
    {!bulk && <button ref={add} type="button" onClick={() => { const row = createRow(); pendingFocus.current = row.id; onChange([...rows, row]); }}>{labels.add}</button>}
    <ContextMenu label={labels.rowMenu} position={menu && rows.some((row) => row.id === menu.id) ? menu.position : null} returnFocus={menu?.trigger} onClose={() => { setMenu(null); }} items={[
      { id: 'delete', label: labels.delete, danger: true, onSelect: () => { onChange(rows.filter((row) => row.id !== menu?.id)); add.current?.focus(); } },
    ]} />
  </div>;
}
