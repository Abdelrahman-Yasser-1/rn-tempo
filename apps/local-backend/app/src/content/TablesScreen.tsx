import { useMutation } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi, useCapabilities } from '../api/context';
import { atLeast } from '../api/team';
import type { GenerateRowsResult } from '../api/admin-api.gen';
import type { CollectionDef, DataPage, Definition, FieldDef } from '../api/types';
import { ConfirmDialog, ContextMenu, menuPosition, useToast, type MenuItem, type MenuPosition } from '../components';
import { emptySelection, type SelectionState } from '../components/useSelection';
import { Tip } from '../guide/Tip';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useRole, Write } from '../hooks/team';
import { useLossFlow } from '../hooks/useLossFlow';
import { errorMessage } from '../lib/errors';
import { parseCsv, rowsFromImport, toCsv } from '../lib/rows';
import { ConfirmDialog as LossConfirm } from '../ui/ConfirmDialog';
import { LossDialog } from '../ui/LossDialog';
import { ErrorNote } from '../ui/bits';
import { FieldsSheet, TableTabs, TableViewPanel, type TableView } from './FieldsSheet';
import { Grid, type GridMenuRequest } from './Grid';
import { previousValues } from './record';
import { RecordEditor } from './RecordEditor';
import { generatedNote, GenerateRowsDialog, ImportPreviewDialog, SetFieldDialog } from './TableDialogs';
import { cellValue, duplicateValues, nextSort, planImport, rowKey, servedAt, tableSummary, unchanged, type ImportPlan, type Row, type Sort } from './tables';
import { Skeleton } from '../ui/Skeleton';

const PAGE = 50;
type Menu = Readonly<{ kind: 'export' | 'more' | 'row'; position: MenuPosition; keys?: readonly string[] }>;
/** The record beside the grid (`row` is `null` for a new one). `n` counts openings, so reopening starts afresh. */
type Opened = Readonly<{ row: Row | null; n: number }>;
/** Where the editor goes next: a record, a new record, or away (`null`). */
type Target = Row | 'new' | null;

/** Runs one admin call per record and counts what failed, naming the first few. */
async function each(rows: readonly Row[], call: (row: Row) => Promise<unknown>): Promise<{ done: number; failed: string[] }> {
  let done = 0;
  const failed: string[] = [];
  for (const row of rows) {
    try {
      await call(row);
      done += 1;
    } catch (failure) {
      if (failed.length < 3) failed.push(`${rowKey(row) === '' ? 'A record' : `Record ${rowKey(row)}`}: ${errorMessage(failure)}`);
    }
  }
  return { done, failed };
}
const counted = (count: number) => `${String(count)} ${count === 1 ? 'record' : 'records'}`;

/** D2: one table's records in a grid, with inline edit, multi-select, import and export. Its Fields tab is D4. */
export function TablesScreen({ backend, table, tables }: Readonly<{ backend: string; table: CollectionDef; tables: readonly string[] }>) {
  const api = useApi();
  const { reveal: canReveal } = useCapabilities();
  const canWrite = atLeast(useRole(), 'editor');
  const refresh = useRefresh(backend);
  const base = `/data/${encodeURIComponent(table.name)}`;
  const [skip, setSkip] = useState(0);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>(null);
  const [selection, setSelection] = useState<SelectionState>(emptySelection);
  const [menu, setMenu] = useState<Menu | null>(null);
  const { addToast } = useToast();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [changed, setChanged] = useState<readonly string[]>([]);
  const [leaving, setLeaving] = useState<{ target: Target; then?: () => void } | null>(null);
  const [view, setView] = useState<TableView>('records');
  const switched = useRef(false);
  const takeFocus = useCallback(() => { const was = switched.current; switched.current = false; return was; }, []);
  const openRow = opened === null ? null : opened.row;
  const [deleting, setDeleting] = useState<readonly string[] | null>(null);
  const [setting, setSetting] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [importing, setImporting] = useState<{ fileName: string; plan: ImportPlan } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const query = `${base}?limit=${String(PAGE)}&skip=${String(skip)}${q === '' ? '' : `&q=${encodeURIComponent(q)}`}${sort === null ? '' : `&sort=${sort.desc ? '-' : ''}${encodeURIComponent(sort.field)}`}`;
  const page = useAdminQuery<DataPage>(backend, query);
  const definition = useAdminQuery<Definition>(backend, '/definition');
  const rows = page.data?.rows ?? [];
  const total = page.data?.total;
  const picked = (keys: readonly string[]) => rows.filter((row) => keys.includes(rowKey(row)));
  const restart = () => { setSelection(emptySelection); setSkip(0); };
  const report = (verb: string, result: { done: number; failed: string[] }) => {
    setNote(`${verb} ${counted(result.done)}.${result.failed.length > 0 ? ` ${result.failed.join(' ')}` : ''}`);
  };

  const commit = useMutation({
    mutationFn: ({ row, field, value }: { row: Row; field: FieldDef; value: unknown }) => adminSend(api, backend, 'PATCH', `${base}/${encodeURIComponent(rowKey(row))}`, { [field.name]: value }),
    onMutate: () => { setProblem(null); },
    onError: (failure, { row, field }) => { setProblem(`${field.name} of record ${rowKey(row)} was not saved: ${errorMessage(failure)}`); },
    onSettled: () => refresh(),
  });
  const remove = useMutation({
    mutationFn: (keys: readonly string[]) => each(picked(keys), (row) => adminSend(api, backend, 'DELETE', `${base}/${encodeURIComponent(rowKey(row))}`)),
    onSuccess: async (result, keys) => {
      setDeleting(null);
      setSelection(emptySelection);
      if (openRow !== null && keys.includes(rowKey(openRow))) go(null);
      report('Deleted', result);
      await refresh();
    },
  });
  const generate = useMutation({
    mutationFn: (input: { count: number; seed?: string }) => adminSend<GenerateRowsResult>(api, backend, 'POST', `/content/tables/${encodeURIComponent(table.name)}/generate`, input),
    onSuccess: async (result) => {
      setGenerating(false);
      restart();
      setNote(generatedNote(result));
      await refresh();
    },
  });
  const duplicate = useMutation({
    mutationFn: (keys: readonly string[]) => each(picked(keys), (row) => adminSend(api, backend, 'POST', base, duplicateValues(table.fields, row))),
    onSuccess: async (result) => { report('Duplicated', result); await refresh(); },
  });
  const setField = useMutation({
    mutationFn: ({ field, value }: { field: FieldDef; value: unknown }) => each(picked(selection.selected), (row) => adminSend(api, backend, 'PATCH', `${base}/${encodeURIComponent(rowKey(row))}`, { [field.name]: value })),
    onSuccess: async (result) => { setSetting(false); report('Changed', result); await refresh(); },
  });
  const exportAs = useMutation({
    mutationFn: async ({ kind, keys }: { kind: 'json' | 'csv'; keys?: readonly string[] }) => {
      let list: Row[] = keys === undefined ? [] : picked(keys);
      if (keys === undefined) {
        for (let at = 0; at < 100_000; at += 1000) {
          const chunk = await adminGet<DataPage>(api, backend, `${base}?limit=1000&skip=${String(at)}`);
          list = [...list, ...chunk.rows];
          if (list.length >= chunk.total || chunk.rows.length === 0) break;
        }
      }
      const text = kind === 'json' ? `${JSON.stringify(list, null, 2)}\n` : toCsv(table.fields, list);
      return { saved: await api.saveExport(table.name, kind, text), count: list.length };
    },
    onSuccess: ({ saved, count }) => { if (saved !== null) setNote(`Saved ${counted(count)} to ${saved}.`); },
  });
  const pickFile = useMutation({
    mutationFn: async () => {
      const file = await api.pickImportFile();
      if (file === null) return null;
      const parsed = rowsFromImport(file.name, file.text, table.fields);
      if ('error' in parsed) throw new Error(parsed.error);
      const header = file.name.toLowerCase().endsWith('.csv') ? (parseCsv(file.text)[0] ?? []) : [];
      return { fileName: file.name, plan: planImport(table.fields, parsed.rows, header) };
    },
    onSuccess: (result) => { if (result !== null) setImporting(result); },
  });
  const importRows = useMutation({
    mutationFn: (plan: ImportPlan) => each(plan.rows, (row) => adminSend(api, backend, 'POST', base, row)),
    onSuccess: async (result) => { setImporting(null); restart(); report('Imported', result); await refresh(); },
  });
  const reveal = useMutation({ mutationFn: () => api.reveal(backend, 'database') });
  const drop = useLossFlow(
    (confirm) => adminSend(api, backend, 'DELETE', `/collections/${encodeURIComponent(table.name)}${confirm ? '?confirm=true' : ''}`),
    () => { setDropping(false); void refresh(); },
  );

  const openedKey = opened === null ? null : opened.row === null ? 'new' : rowKey(opened.row);
  const go = (target: Target) => {
    setLeaving(null);
    setChanged([]);
    if (target === null) {
      setOpened(null);
      requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>('.content-grid [tabindex="0"]')?.focus(); });
    } else setOpened((now) => ({ row: target === 'new' ? null : target, n: (now?.n ?? 0) + 1 }));
  };
  /** Opens, moves or closes the editor, asking first when its changes are not saved. */
  const requestOpen = (target: Target) => {
    const targetKey = target === null ? null : target === 'new' ? 'new' : rowKey(target);
    if (targetKey === openedKey && target !== 'new') return;
    if (changed.length > 0) setLeaving({ target });
    else go(target);
  };
  const at = openRow === null ? -1 : rows.findIndex((row) => rowKey(row) === openedKey);
  const above = at > 0 ? rows[at - 1] : undefined;
  const below = at >= 0 ? rows[at + 1] : undefined;
  /** Saved or added: the grid reads again, and the change can be undone from the notice. */
  const onSaved = (saved: Row, before: Row | null, names: readonly string[]) => {
    const key = rowKey(saved);
    void refresh();
    if (before === null) {
      setOpened((now) => ({ row: saved, n: (now?.n ?? 0) + 1 }));
      addToast({
        message: `Added record ${key} to ${table.name}.`,
        undo: { label: 'Undo', onClick: () => { undoAdd(key); } },
      });
      return;
    }
    addToast({
      message: `Saved ${names.length === 1 ? (names[0] ?? '') : `${String(names.length)} fields`} of record ${key}.`,
      undo: { label: 'Undo', onClick: () => { undoSave(key, previousValues(before, names)); } },
    });
  };
  const undoAdd = (key: string) => {
    adminSend(api, backend, 'DELETE', `${base}/${encodeURIComponent(key)}`)
      .then(() => {
        setOpened((now) => (now !== null && now.row !== null && rowKey(now.row) === key ? null : now));
        void refresh();
      })
      .catch((failure: unknown) => { setProblem(`Record ${key} was not removed: ${errorMessage(failure)}`); });
  };
  const undoSave = (key: string, values: Row) => {
    adminSend<Row>(api, backend, 'PATCH', `${base}/${encodeURIComponent(key)}`, values)
      .then((restored) => {
        setOpened((now) => (now !== null && now.row !== null && rowKey(now.row) === key ? { row: restored, n: now.n + 1 } : now));
        void refresh();
      })
      .catch((failure: unknown) => { setProblem(`Record ${key} was not put back: ${errorMessage(failure)}`); });
  };

  const onCommit = (row: Row, field: FieldDef, draft: string) => {
    if (unchanged(field, row, draft)) return;
    const read = cellValue(field, draft);
    if ('problem' in read) setProblem(`${field.name} of record ${rowKey(row)}: ${read.problem}`);
    else commit.mutate({ row, field, value: read.value });
  };
  const exportItems: MenuItem[] = [
    { id: 'json', label: 'Export as JSON', onSelect: () => { exportAs.mutate({ kind: 'json' }); } },
    { id: 'csv', label: 'Export as CSV', onSelect: () => { exportAs.mutate({ kind: 'csv' }); } },
  ];
  const moreItems: MenuItem[] = [
    ...(canReveal ? [{ id: 'reveal', label: 'Show database file', onSelect: () => { reveal.mutate(); } }] : []),
    ...(canWrite ? [{ id: 'generate', label: 'Generate rows…', disabledReason: table.fields.length === 0 ? 'Add a field first' : undefined, onSelect: () => { generate.reset(); setGenerating(true); } }] : []),
    ...(canWrite ? [{ id: 'drop', label: `Delete the table ${table.name}…`, danger: true, onSelect: () => { setDropping(true); } }] : []),
  ];
  const rowItems = (keys: readonly string[]): MenuItem[] => {
    const one = keys.length === 1 ? picked(keys)[0] : undefined;
    return [
      ...(one === undefined ? [] : [{ id: 'open', label: 'Open record', onSelect: () => { requestOpen(one); } }]),
      ...(canWrite ? [{ id: 'duplicate', label: keys.length === 1 ? 'Duplicate' : `Duplicate ${String(keys.length)}`, onSelect: () => { duplicate.mutate(keys); } }] : []),
      { id: 'export', label: keys.length === 1 ? 'Export as JSON' : `Export ${String(keys.length)} as JSON`, onSelect: () => { exportAs.mutate({ kind: 'json', keys }); } },
      ...(canWrite ? [{ id: 'delete', label: keys.length === 1 ? 'Delete…' : `Delete ${String(keys.length)}…`, danger: true, onSelect: () => { setDeleting(keys); } }] : []),
    ];
  };
  const selected = selection.selected.filter((key) => rows.some((row) => rowKey(row) === key));
  const busy = remove.isPending || duplicate.isPending || setField.isPending || importRows.isPending || exportAs.isPending;
  const error = [page.error, exportAs.error, pickFile.error, duplicate.error, reveal.error].find((item) => item !== null) ?? null;

  /** Fields is the other tab: an open record closes first, asking when its changes are not saved. */
  const showView = (next: TableView) => {
    if (next === view) return;
    if (next === 'records') setView(next);
    else if (changed.length > 0) setLeaving({ target: null, then: () => { setView(next); } });
    else { go(null); setView(next); }
  };
  const tabs = <TableTabs table={table} view={view} onView={(next) => { switched.current = true; showView(next); }} takeFocus={takeFocus} />;
  if (view === 'fields') return <FieldsSheet backend={backend} table={table} tables={tables} total={total} canWrite={canWrite} tabs={tabs} />;

  return (
    <div className="content-split">
      <section className="content-table" aria-labelledby="content-table-title">
        <header className="content-head">
          <div>
            <h2 id="content-table-title">{table.name}</h2>
            <p className="content-sub">{tableSummary(table, total, servedAt(definition.data, table.name))}</p>
          </div>
          <div className="content-actions">
            <Write>
              <button type="button" className="ghost" disabled={table.fields.length === 0 || pickFile.isPending} onClick={() => { pickFile.mutate(); }}>Import</button>
            </Write>
            <button type="button" className="ghost" aria-haspopup="menu" disabled={exportAs.isPending} onClick={(event) => { setMenu({ kind: 'export', position: menuPosition(event.currentTarget) }); }}>Export</button>
            <Write>
              <button type="button" className="primary" disabled={table.fields.length === 0} onClick={() => { requestOpen('new'); }}>New record</button>
            </Write>
            {moreItems.length > 0 ? (
              <button type="button" className="ghost" aria-haspopup="menu" aria-label={`More actions for ${table.name}`} onClick={(event) => { setMenu({ kind: 'more', position: menuPosition(event.currentTarget) }); }}>•••</button>
            ) : null}
          </div>
        </header>
        {tabs}
        <TableViewPanel view="records">
          <Tip id="content-tables" screen="data">Double-click a cell or press ↵ to edit it. Tab moves on, Esc cancels. ⌘-click or ⇧-click selects several records.</Tip>
          <div className="content-filters">
            <label className="grow">
              <span className="sr-only">Search {table.name}</span>
              <input type="search" placeholder="Search text fields" value={q} onChange={(event) => { setQ(event.target.value); restart(); }} />
            </label>
            {sort === null ? null : <span className="content-sort-note">{`sorted by ${sort.field} ${sort.desc ? '↓' : '↑'}`}</span>}
          </div>
          {note === null ? null : <p className="ok content-line" role="status">{note}</p>}
          {problem === null ? null : <p className="error content-line" role="alert">{problem}</p>}
          <ErrorNote error={error} />
          <div className="content-scroll" data-scroll-x>
            {table.fields.length === 0 ? (
              <p className="content-empty">{`${table.name} has no fields yet.${canWrite ? ' Open the Fields tab to add the first one.' : ''}`}</p>
            ) : page.data === undefined ? (
              <Skeleton label="Reading the records" variant="table" />
            ) : rows.length === 0 ? (
              <p className="content-empty">{q === '' ? 'No records yet. Choose New record, or Import a JSON or CSV file.' : 'No record matches that search.'}</p>
            ) : (
              <Grid
                table={table.name}
                fields={table.fields}
                rows={rows}
                selection={selection}
                onSelection={setSelection}
                canWrite={canWrite}
                sort={sort}
                onSort={(field) => { setSort(nextSort(sort, field)); restart(); }}
                onCommit={onCommit}
                onOpen={requestOpen}
                current={openRow === null ? null : openedKey}
                onCursorRow={(row) => { if (opened !== null) requestOpen(row); }}
                onDelete={setDeleting}
                onMenu={({ position, keys }: GridMenuRequest) => { setMenu({ kind: 'row', position, keys }); }}
              />
            )}
          </div>
          {total !== undefined && total > PAGE ? (
            <div className="content-pager">
              <button type="button" disabled={skip === 0} onClick={() => { setSelection(emptySelection); setSkip(Math.max(0, skip - PAGE)); }}>Previous</button>
              <span className="muted">{`${String(skip + 1)} to ${String(Math.min(skip + PAGE, total))} of ${String(total)}`}</span>
              <button type="button" disabled={skip + PAGE >= total} onClick={() => { setSelection(emptySelection); setSkip(skip + PAGE); }}>Next</button>
            </div>
          ) : null}
          {selected.length === 0 ? null : (
            <div className="content-selbar" role="group" aria-label="Selected records">
              <strong role="status">{`${String(selected.length)} selected`}</strong>
              <span className="muted">{`of ${String(total ?? rows.length)}`}</span>
              <span className="grow" />
              <Write><button type="button" disabled={busy} onClick={() => { setSetting(true); }}>Set field…</button></Write>
              <Write><button type="button" disabled={busy} onClick={() => { duplicate.mutate(selected); }}>Duplicate</button></Write>
              <button type="button" disabled={busy} onClick={() => { exportAs.mutate({ kind: 'json', keys: selected }); }}>{`Export ${String(selected.length)}`}</button>
              <Write><button type="button" className="bad" aria-keyshortcuts="Meta+Backspace" disabled={busy} onClick={() => { setDeleting(selected); }}>Delete</button></Write>
              <button type="button" className="ghost" onClick={() => { setSelection(emptySelection); }}>Clear selection</button>
            </div>
          )}
        </TableViewPanel>

        <ContextMenu
          label={menu?.kind === 'export' ? 'Export' : menu?.kind === 'more' ? `More actions for ${table.name}` : 'Record actions'}
          position={menu?.position ?? null}
          items={menu === null ? [] : menu.kind === 'export' ? exportItems : menu.kind === 'more' ? moreItems : rowItems(menu.keys ?? [])}
          onClose={() => { setMenu(null); }}
        />
        <ConfirmDialog
          open={leaving !== null}
          title={openedKey === 'new' ? 'Discard the new record?' : `Discard changes to record ${openedKey ?? ''}?`}
          description={openedKey === 'new' ? 'What you typed is not saved.' : `Your changes to ${changed.join(', ')} are not saved.`}
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          danger
          onCancel={() => { setLeaving(null); }}
          onConfirm={() => { if (leaving !== null) { go(leaving.target); leaving.then?.(); } }}
        />
        <ConfirmDialog
          open={deleting !== null}
          title={`Delete ${counted(deleting?.length ?? 0)}?`}
          description={`${deleting !== null && deleting.length <= 5 ? `${deleting.length === 1 ? 'Record' : 'Records'} ${deleting.join(', ')} of ${table.name} ${deleting.length === 1 ? 'is' : 'are'}` : `These records of ${table.name} are`} deleted for good.`}
          confirmLabel={`Delete ${counted(deleting?.length ?? 0)}`}
          cancelLabel="Cancel"
          danger
          onCancel={() => { if (!remove.isPending) setDeleting(null); }}
          onConfirm={() => { if (deleting !== null && !remove.isPending) remove.mutate(deleting); }}
        />
        {setting ? <SetFieldDialog fields={table.fields} count={selected.length} busy={setField.isPending} error={setField.error} onClose={() => { setSetting(false); }} onApply={(field, value) => { setField.mutate({ field, value }); }} /> : null}
        {generating ? <GenerateRowsDialog table={table.name} busy={generate.isPending} error={generate.error} onClose={() => { if (!generate.isPending) setGenerating(false); }} onGenerate={(input) => { generate.mutate(input); }} /> : null}
        {importing === null ? null : (
          <ImportPreviewDialog table={table.name} fileName={importing.fileName} plan={importing.plan} busy={importRows.isPending} error={importRows.error} onClose={() => { setImporting(null); }} onImport={() => { importRows.mutate(importing.plan); }} />
        )}
        {dropping && drop.lost === null ? (
          <LossConfirm title={`Delete the table ${table.name}?`} confirmLabel="Delete table" busy={drop.busy} onCancel={() => { setDropping(false); }} onConfirm={() => { void drop.start(); }}>
            <p>
              The table <strong>{table.name}</strong>, its fields and its {counted(table.rows ?? 0)} are deleted. Endpoints that use it stop working until you change them.
            </p>
            <ErrorNote error={drop.error} />
          </LossConfirm>
        ) : null}
        {drop.lost === null ? null : <LossDialog message={drop.lost.message} items={drop.lost.items} busy={drop.busy} onConfirm={() => void drop.confirm()} onCancel={() => { drop.cancel(); setDropping(false); }} />}
      </section>
      {opened === null ? null : (
        <RecordEditor
          key={`${openedKey ?? ''}:${String(opened.n)}`}
          backend={backend}
          table={table}
          row={opened.row}
          canWrite={canWrite}
          onStep={{ ...(above === undefined ? {} : { up: () => { requestOpen(above); } }), ...(below === undefined ? {} : { down: () => { requestOpen(below); } }) }}
          onChanged={setChanged}
          onSaved={onSaved}
          onDelete={() => { if (openedKey !== null && openedKey !== 'new') setDeleting([openedKey]); }}
          onClose={() => { requestOpen(null); }}
        />
      )}
    </div>
  );
}
