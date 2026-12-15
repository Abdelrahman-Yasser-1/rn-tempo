import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';

import type { FieldDef } from '../api/types';
import { selectItem, type SelectionState } from '../components/useSelection';
import { cellDraft, cellText, rowKey, type Row, type Sort } from './tables';
import { Checkbox } from '../ui/controls';

type Cell = Readonly<{ row: number; col: number }>;
type Editing = Cell & Readonly<{ draft: string }>;
export type GridMenuRequest = Readonly<{ position: { x: number; y: number }; keys: readonly string[] }>;

export interface GridProps {
  table: string;
  fields: readonly FieldDef[];
  rows: readonly Row[];
  selection: SelectionState;
  onSelection: (next: SelectionState) => void;
  canWrite: boolean;
  sort: Sort;
  onSort: (field: string) => void;
  /** A finished cell edit; the parent reads the text and saves it. */
  onCommit: (row: Row, field: FieldDef, draft: string) => void;
  /** ↵ or a double-click on the id: the record opens. */
  onOpen: (row: Row) => void;
  /** ⌘⌫ (Ctrl+Backspace) or Delete: the parent confirms deleting these records. */
  onDelete: (keys: readonly string[]) => void;
  /** Right-click, Shift+F10 or the Menu key on a row. */
  onMenu: (request: GridMenuRequest) => void;
  /** The id of the record open beside the grid; its row is marked. */
  current?: string | null;
  /** The focused cell moved to another row (arrow keys or a click), so an open record can follow it. */
  onCursorRow?: (row: Row) => void;
}

/** Column 0 selects the row, column 1 is the id, and each field follows. */
const FIRST_FIELD = 2;

/**
 * The editor inside a cell. A key that finishes the edit marks the control as done first, so the blur that follows
 * (when the editor goes away) does not save a second time.
 */
function Editor({ field, draft, label, onDraft, onKey, onBlur }: Readonly<{ field: FieldDef; draft: string; label: string; onDraft: (text: string) => void; onKey: (event: KeyboardEvent<HTMLElement>) => void; onBlur: () => void }>) {
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null);
  useEffect(() => {
    ref.current?.focus();
    if (ref.current instanceof HTMLInputElement) ref.current.select();
  }, []);
  const common = {
    ref,
    'aria-label': label,
    className: 'content-cell-editor',
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Enter' || event.key === 'Escape' || event.key === 'Tab') event.currentTarget.dataset.done = 'true';
      onKey(event);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.dataset.done !== 'true') onBlur();
    },
  };
  if (field.type === 'boolean' || field.type === 'enum') {
    const options = field.type === 'boolean' ? ['true', 'false'] : ['', ...(field.enumValues ?? [])];
    return (
      <select {...common} value={draft} onChange={(event) => { onDraft(event.target.value); }}>
        {options.map((option) => <option key={option} value={option}>{option === '' ? '(none)' : option}</option>)}
      </select>
    );
  }
  return <input {...common} value={draft} spellCheck={false} onChange={(event) => { onDraft(event.target.value); }} />;
}

/** The records of one table as a spreadsheet-like grid: one focused cell, inline edit and multi-select. */
export function Grid({ table, fields, rows, selection, onSelection, canWrite, sort, onSort, onCommit, onOpen, onDelete, onMenu, current = null, onCursorRow }: GridProps) {
  const ids = rows.map(rowKey);
  const lastCol = FIRST_FIELD + fields.length - 1;
  const [cursor, setCursor] = useState<Cell>({ row: 0, col: 1 });
  const [editing, setEditing] = useState<Editing | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const pendingFocus = useRef<Cell | null>(null);
  const allBox = useRef<HTMLInputElement>(null);
  const here = { row: Math.min(cursor.row, Math.max(0, rows.length - 1)), col: Math.min(cursor.col, lastCol) };
  const selected = selection.selected.filter((key) => ids.includes(key));

  /** Moves the cursor; a move to another row is reported so the record beside the grid follows. */
  const moveCursor = (cell: Cell) => {
    const row = rows[cell.row];
    if (cell.row !== here.row && row !== undefined) onCursorRow?.(row);
    setCursor(cell);
  };
  const focusCell = (cell: Cell) => {
    moveCursor(cell);
    pendingFocus.current = cell;
  };
  useLayoutEffect(() => {
    const want = pendingFocus.current;
    if (want === null || editing !== null) return;
    pendingFocus.current = null;
    tableRef.current?.querySelector<HTMLElement>(`[data-cell="${String(want.row)}:${String(want.col)}"]`)?.focus();
  });
  useEffect(() => {
    if (allBox.current) allBox.current.indeterminate = selected.length > 0 && selected.length < ids.length;
  });

  const fieldAt = (col: number): FieldDef | undefined => fields[col - FIRST_FIELD];
  const begin = (cell: Cell) => {
    const field = fieldAt(cell.col);
    const row = rows[cell.row];
    if (!canWrite || field === undefined || row === undefined) return;
    setCursor(cell);
    setEditing({ ...cell, draft: cellDraft(field, row) });
  };
  /** Ends the edit: saves unless cancelled, then moves on (Tab) or back to the cell. */
  const finish = (save: boolean, step: 0 | 1 | -1 = 0, refocus = true) => {
    const current = editing;
    if (current === null) return;
    setEditing(null);
    const field = fieldAt(current.col);
    const row = rows[current.row];
    if (save && field !== undefined && row !== undefined) onCommit(row, field, current.draft);
    if (step === 0) {
      if (refocus) focusCell(current);
      return;
    }
    let { row: r, col: c } = current;
    c += step;
    if (c > lastCol) [r, c] = [r + 1, FIRST_FIELD];
    if (c < FIRST_FIELD) [r, c] = [r - 1, lastCol];
    if (r < 0 || r >= rows.length) focusCell(current);
    else begin({ row: r, col: c });
  };
  const toggle = (key: string, range = false) => {
    onSelection(selectItem(ids, selection, key, range ? { shiftKey: true } : { ctrlKey: true }));
  };
  const toggleAll = () => {
    onSelection(selected.length === ids.length ? { selected: [], focused: null, anchor: null } : { selected: ids, focused: ids[0] ?? null, anchor: ids[0] ?? null });
  };
  const keysFor = (key: string) => (selected.includes(key) ? selected : [key]);

  const onCellKey = (event: KeyboardEvent<HTMLElement>, cell: Cell, element: HTMLElement) => {
    const row = rows[cell.row];
    if (row === undefined) return;
    const key = rowKey(row);
    const mod = event.metaKey || event.ctrlKey;
    const move = (next: Cell) => {
      event.preventDefault();
      focusCell({ row: Math.max(0, Math.min(rows.length - 1, next.row)), col: Math.max(0, Math.min(lastCol, next.col)) });
    };
    switch (event.key) {
      case 'ArrowDown': move({ ...cell, row: cell.row + 1 }); return;
      case 'ArrowUp': move({ ...cell, row: cell.row - 1 }); return;
      case 'ArrowRight': move({ ...cell, col: cell.col + 1 }); return;
      case 'ArrowLeft': move({ ...cell, col: cell.col - 1 }); return;
      case 'Home': move(mod ? { row: 0, col: 0 } : { ...cell, col: 0 }); return;
      case 'End': move(mod ? { row: rows.length - 1, col: lastCol } : { ...cell, col: lastCol }); return;
      case ' ': event.preventDefault(); toggle(key, event.shiftKey); return;
      case 'Escape':
        if (selected.length > 0) { event.preventDefault(); onSelection({ selected: [], focused: key, anchor: null }); }
        return;
      case 'Enter':
      case 'F2':
        event.preventDefault();
        if (cell.col === 0) toggle(key);
        else if (cell.col === 1) onOpen(row);
        else begin(cell);
        return;
      case 'Backspace':
      case 'Delete':
        if (canWrite && (mod || event.key === 'Delete')) { event.preventDefault(); onDelete(keysFor(key)); }
        return;
      case 'ContextMenu':
      case 'F10': {
        if (event.key === 'F10' && !event.shiftKey) return;
        event.preventDefault();
        const rect = element.getBoundingClientRect();
        if (!selected.includes(key)) onSelection(selectItem(ids, selection, key));
        onMenu({ position: { x: rect.left, y: rect.bottom }, keys: keysFor(key) });
        return;
      }
      default:
        if (mod && event.key.toLowerCase() === 'a') { event.preventDefault(); onSelection({ selected: ids, focused: key, anchor: ids[0] ?? null }); }
    }
  };
  const onCellClick = (event: MouseEvent<HTMLElement>, cell: Cell) => {
    const key = ids[cell.row];
    moveCursor(cell);
    if (key !== undefined && (event.metaKey || event.ctrlKey || event.shiftKey)) onSelection(selectItem(ids, selection, key, event));
  };
  const onCellDouble = (cell: Cell) => {
    const row = rows[cell.row];
    if (row === undefined || editing !== null) return;
    if (cell.col === 1) onOpen(row);
    else if (cell.col >= FIRST_FIELD) begin(cell);
  };
  /** Cells share one set of handlers on the body; each cell names itself in `data-cell`. */
  const cellOf = (target: EventTarget): { cell: Cell; element: HTMLElement } | null => {
    const element = target instanceof Element ? target.closest<HTMLElement>('[data-cell]') : null;
    const [row, col] = (element?.dataset.cell ?? '').split(':').map(Number);
    return element === null || row === undefined || col === undefined || Number.isNaN(row) || Number.isNaN(col) ? null : { cell: { row, col }, element };
  };
  const onRowMenu = (event: MouseEvent<HTMLElement>, key: string) => {
    event.preventDefault();
    if (!selected.includes(key)) onSelection(selectItem(ids, selection, key));
    onMenu({ position: { x: event.clientX, y: event.clientY }, keys: keysFor(key) });
  };

  const header = (name: string) => (
    <th key={name} scope="col" aria-sort={sort?.field === name ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" className="content-sort" onClick={() => { onSort(name); }}>
        {name}
        {sort?.field === name ? <span aria-hidden="true">{sort.desc ? ' ↓' : ' ↑'}</span> : null}
      </button>
    </th>
  );

  return (
    <table ref={tableRef} className="content-grid" role="grid" aria-label={`Records of ${table}`} aria-multiselectable="true" aria-rowcount={rows.length + 1}>
      <thead>
        <tr>
          <th scope="col" className="content-check">
            <Checkbox ref={allBox}  tabIndex={-1} aria-label="Select all records on this page" checked={ids.length > 0 && selected.length === ids.length} readOnly onClick={toggleAll} />
          </th>
          {header('id')}
          {fields.map((field) => header(field.name))}
        </tr>
      </thead>
      <tbody
        onKeyDown={(event) => { const found = cellOf(event.target); if (found) onCellKey(event, found.cell, found.element); }}
        onClick={(event) => { const found = cellOf(event.target); if (found) onCellClick(event, found.cell); }}
        onDoubleClick={(event) => { const found = cellOf(event.target); if (found) onCellDouble(found.cell); }}
        onFocus={(event) => { const found = cellOf(event.target); if (found && (found.cell.row !== cursor.row || found.cell.col !== cursor.col)) moveCursor(found.cell); }}
      >
        {rows.map((row, r) => {
          const key = rowKey(row);
          const isSelected = selected.includes(key);
          const props = (col: number) => ({
            'data-cell': `${String(r)}:${String(col)}`,
            role: 'gridcell',
            tabIndex: here.row === r && here.col === col && editing === null ? 0 : -1,
          });
          return (
            <tr key={key} aria-selected={isSelected} aria-current={current === key ? 'true' : undefined} className={[isSelected ? 'selected' : '', current === key ? 'current' : ''].join(' ').trim() || undefined} onContextMenu={(event) => { onRowMenu(event, key); }}>
              <td {...props(0)} className="content-check">
                <Checkbox tabIndex={-1} aria-label={`Select record ${key}`} checked={isSelected} readOnly onClick={(event) => { event.stopPropagation(); setCursor({ row: r, col: 0 }); toggle(key, event.shiftKey); }} />
              </td>
              <td {...props(1)} className="mono">{key}</td>
              {fields.map((field, f) => {
                const col = FIRST_FIELD + f;
                const isEditing = editing?.row === r && editing.col === col;
                const value = row[field.name];
                return (
                  <td key={field.name} {...props(col)} className={[field.type === 'number' || field.type === 'relation' || field.type === 'boolean' ? 'mono' : '', isEditing ? 'edit' : ''].join(' ').trim() || undefined}>
                    {isEditing ? (
                      <Editor
                        field={field}
                        draft={editing.draft}
                        label={`${field.name} of record ${key}`}
                        onDraft={(draft) => { setEditing({ ...editing, draft }); }}
                        onBlur={() => { finish(true, 0, false); }}
                        onKey={(event) => {
                          event.stopPropagation();
                          if (event.key === 'Enter') { event.preventDefault(); finish(true); }
                          else if (event.key === 'Escape') { event.preventDefault(); finish(false); }
                          else if (event.key === 'Tab') { event.preventDefault(); finish(true, event.shiftKey ? -1 : 1); }
                        }}
                      />
                    ) : field.type === 'boolean' && typeof value === 'boolean' ? (
                      <span className={value ? 'content-true' : 'content-false'}>{String(value)}</span>
                    ) : (
                      cellText(value)
                    )}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
