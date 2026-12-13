import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { CollectionDef, Definition, FieldDef } from '../api/types';
import { ContextMenu, menuPosition, TabPanel, Tabs, tabWiring, useToast, type MenuItem, type MenuPosition, type TabLabels } from '../components';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { Write } from '../hooks/team';
import { useLossFlow } from '../hooks/useLossFlow';
import { errorMessage } from '../lib/errors';
import { ConfirmDialog as LossConfirm } from '../ui/ConfirmDialog';
import { LossDialog } from '../ui/LossDialog';
import { ErrorNote } from '../ui/bits';
import { FieldDialog, type FieldMode } from './FieldDialog';
import { ACCESS_WORDS, draftOf, fieldFrom, fieldTypeText, hiddenForRead, hiddenOf, tableAccess, withFieldMoved, withHidden, type Access, type FieldDraft, type HiddenByEndpoint } from './fields';

export type TableView = 'records' | 'fields';
const TAB_GROUP = 'content-table';
const LABELS: TabLabels = {
  list: 'Table views',
  more: 'More views',
  close: (title) => `Close ${title}`,
  menu: (title) => `${title} actions`,
  closeTab: 'Close',
  closeOthers: 'Close others',
  closeAll: 'Close all',
  pin: 'Pin',
  unpin: 'Unpin',
  pinnedReason: 'Always shown',
  running: 'Running',
  unsaved: 'Unsaved changes',
};
const none = () => undefined;

/**
 * Records and Fields of one table, as tabs under its header (D2, D4). Each view draws its own screen, so the tabs are
 * drawn again on a switch; `takeFocus` says whether the switch came from them, so focus moves to the new active tab.
 */
export function TableTabs({ table, view, onView, takeFocus }: Readonly<{ table: CollectionDef; view: TableView; onView: (view: TableView) => void; takeFocus: () => boolean }>) {
  useEffect(() => {
    if (takeFocus()) document.getElementById(tabWiring(TAB_GROUP, view).tabId)?.focus();
  }, [takeFocus, view]);
  const tabs = [
    { id: 'records', title: 'Records' },
    { id: 'fields', title: `Fields ${String(table.fields.length)}` },
  ];
  return (
    <div className="content-tabs">
      <Tabs id={TAB_GROUP} variant="segmented" fixed tabs={tabs} activeId={view} labels={LABELS} onActivate={(id) => { onView(id as TableView); }} onClose={none} onPin={none} onReorder={none} />
    </div>
  );
}

/** One tab's panel; the other tab's panel is there, empty and hidden, so each tab controls a panel. */
export function TableViewPanel({ view, children }: Readonly<{ view: TableView; children: ReactNode }>) {
  return (
    <>
      <TabPanel groupId={TAB_GROUP} tabId={view} active>{children}</TabPanel>
      <TabPanel groupId={TAB_GROUP} tabId={view === 'records' ? 'fields' : 'records'} active={false}>{null}</TabPanel>
    </>
  );
}

type Removing = Readonly<{ field: FieldDef }>;
type Menu = Readonly<{ field: FieldDef; position: MenuPosition; trigger: HTMLElement }>;
const plural = (count: number, noun: string) => `${String(count)} ${count === 1 ? noun : `${noun}s`}`;

/**
 * D4: a table's fields with their types, Required, and who can read and write each one. Field changes go through the
 * admin API's field routes; one that deletes values asks first and then names what the engine would lose. Read is
 * kept as the hidden fields of the table's endpoints; write follows those endpoints and is not set per field.
 */
export function FieldsSheet({ backend, table, tables, total, canWrite, tabs }: Readonly<{
  backend: string;
  table: CollectionDef;
  tables: readonly string[];
  total: number | undefined;
  canWrite: boolean;
  tabs: ReactNode;
}>) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const { addToast } = useToast();
  const definition = useAdminQuery<Definition>(backend, '/definition');
  const [mode, setMode] = useState<FieldMode | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const pending = useRef<{ run: (confirm: boolean) => Promise<unknown>; done: string } | null>(null);
  const base = `/collections/${encodeURIComponent(table.name)}/fields`;
  const fieldPath = (field: FieldDef, confirm: boolean, tail = '') => `${base}/${encodeURIComponent(field.name)}${tail}${confirm ? '?confirm=true' : ''}`;
  const access = tableAccess(definition.data, table);
  const owner = access.ownerFields.join(', ');

  const flow = useLossFlow(
    async (confirm) => { await pending.current?.run(confirm); },
    () => {
      setNote(pending.current?.done ?? null);
      pending.current = null;
      setMode(null);
      setRemoving(null);
      void refresh();
    },
  );
  const start = (run: (confirm: boolean) => Promise<unknown>, done: string) => {
    pending.current = { run, done };
    setNote(null);
    void flow.start();
  };
  const save = (draft: FieldDraft) => {
    if (mode === null) return;
    if (mode.kind === 'add') start((confirm) => adminSend(api, backend, 'POST', `${base}${confirm ? '?confirm=true' : ''}`, fieldFrom(draft)), `Added ${draft.name.trim()} to ${table.name}.`);
    else if (mode.kind === 'edit') start((confirm) => adminSend(api, backend, 'PUT', fieldPath(mode.field, confirm), fieldFrom(draft, mode.field)), `Saved ${mode.field.name}.`);
    else start((confirm) => adminSend(api, backend, 'POST', fieldPath(mode.field, confirm, '/rename'), { to: draft.name.trim() }), `Renamed ${mode.field.name} to ${draft.name.trim()}.`);
  };

  /** Read and the field order live in the definition, so they are saved through it, read fresh just before. */
  const definitionChange = useMutation({
    mutationFn: async (change: (fresh: Definition) => Definition) => {
      const fresh = await adminGet<Definition>(api, backend, '/definition');
      await adminSend(api, backend, 'PUT', '/definition', change(fresh));
      return fresh;
    },
    onMutate: () => { setNote(null); },
    onSettled: () => refresh(),
  });
  const setRead = (field: FieldDef, level: Access) => {
    let before: HiddenByEndpoint = {};
    definitionChange.mutate(
      (fresh) => {
        before = hiddenOf(fresh, table.name);
        return withHidden(fresh, hiddenForRead(fresh, table.name, field.name, level));
      },
      {
        onSuccess: () => {
          addToast({
            message: `${ACCESS_WORDS[level]} can read ${field.name} now.`,
            undo: { label: 'Undo', onClick: () => { definitionChange.mutate((fresh) => withHidden(fresh, before)); } },
          });
        },
      },
    );
  };
  const move = (field: FieldDef, step: -1 | 1) => {
    definitionChange.mutate((fresh) => withFieldMoved(fresh, table.name, field.name, step), { onSuccess: () => { setNote(`Moved ${field.name} ${step < 0 ? 'up' : 'down'}.`); } });
  };
  const required = useMutation({
    mutationFn: ({ field, on }: { field: FieldDef; on: boolean }) => adminSend(api, backend, 'PUT', fieldPath(field, false), fieldFrom({ ...draftOf(field), required: on }, field)),
    onMutate: () => { setNote(null); },
    onSuccess: (_result, { field, on }) => { setNote(on ? `${field.name} is required now.` : `${field.name} is optional now.`); },
    onSettled: () => refresh(),
  });

  const menuItems = (field: FieldDef): MenuItem[] => {
    const at = table.fields.indexOf(field);
    return [
      { id: 'edit', label: 'Change type and rules…', onSelect: () => { setMode({ kind: 'edit', field }); } },
      { id: 'rename', label: 'Rename…', onSelect: () => { setMode({ kind: 'rename', field }); } },
      { id: 'up', label: 'Move up', ...(at <= 0 ? { disabledReason: 'Already first' } : {}), onSelect: () => { move(field, -1); } },
      { id: 'down', label: 'Move down', ...(at >= table.fields.length - 1 ? { disabledReason: 'Already last' } : {}), onSelect: () => { move(field, 1); } },
      { id: 'separator', separator: true },
      { id: 'remove', label: 'Remove…', danger: true, onSelect: () => { setRemoving({ field }); } },
    ];
  };
  const busy = flow.busy || definitionChange.isPending || required.isPending;
  const count = total ?? table.rows ?? 0;
  const sub = [plural(count, 'record'), plural(table.fields.length, 'field'), ...(owner === '' ? [] : [`owner field: ${owner}`])].join(' · ');
  const others = tables.filter((name) => name !== table.name);
  /** The engine's list of what a change would delete. It sits inside the field's dialog, so their focus traps agree. */
  const lossDialog = flow.lost === null ? null : <LossDialog message={flow.lost.message} items={flow.lost.items} busy={flow.busy} onConfirm={() => void flow.confirm()} onCancel={flow.cancel} />;

  return (
    <section className="content-table" aria-labelledby="content-table-title">
      <header className="content-head">
        <div>
          <h2 id="content-table-title">{table.name}</h2>
          <p className="content-sub">{sub}</p>
        </div>
        <div className="content-actions">
          <Write><button type="button" className="primary" onClick={() => { setNote(null); setMode({ kind: 'add' }); }}>Add field</button></Write>
        </div>
      </header>
      {tabs}
      <TableViewPanel view="fields">
        {note === null ? null : <p className="ok content-line" role="status">{note}</p>}
        <ErrorNote error={[definition.error, definitionChange.error, required.error].map((item) => (item === null ? null : errorMessage(item))).find((item) => item !== null) ?? null} />
        <div className="content-scroll fields-sheet">
          <table className="users-table" aria-label={`Fields of ${table.name}`}>
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Type</th>
                <th scope="col">Required</th>
                <th scope="col">Read</th>
                <th scope="col">Write</th>
                {canWrite ? <th scope="col"><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="k">id</td>
                <td className="v">id · generated</td>
                <td>Always</td>
                <td>{ACCESS_WORDS[access.id.read]}</td>
                <td>{ACCESS_WORDS.nobody}</td>
                {canWrite ? <td /> : null}
              </tr>
              {table.fields.map((field) => {
                const rule = access.fields.get(field.name);
                const read = rule?.read ?? 'nobody';
                const choices = rule?.readChoices ?? [];
                return (
                  <tr key={field.name}>
                    <td className="k">
                      {field.name}
                      {access.ownerFields.includes(field.name) ? <> <span className="content-chip fields-owner">owner</span></> : null}
                    </td>
                    <td className="v">{fieldTypeText(field)}</td>
                    <td>
                      <input type="checkbox" role="switch" className="content-switch" aria-label={`${field.name} is required`} checked={field.required === true} disabled={!canWrite || busy} onChange={(event) => { required.mutate({ field, on: event.target.checked }); }} />
                    </td>
                    <td>
                      {canWrite && choices.length > 1 ? (
                        <select aria-label={`Who can read ${field.name}`} value={read} disabled={busy || definition.data === undefined} onChange={(event) => { setRead(field, event.target.value as Access); }}>
                          {choices.map((level) => <option key={level} value={level}>{ACCESS_WORDS[level]}</option>)}
                        </select>
                      ) : (
                        ACCESS_WORDS[read]
                      )}
                    </td>
                    <td>{rule === undefined ? '' : access.ownerFields.includes(field.name) && rule.write === 'nobody' ? 'Nobody · set to the caller' : ACCESS_WORDS[rule.write]}</td>
                    {canWrite ? (
                      <td className="users-act">
                        <button type="button" className="ghost" aria-haspopup="menu" aria-label={`Actions for ${field.name}`} disabled={busy} onClick={(event) => { setMenu({ field, position: menuPosition(event.currentTarget), trigger: event.currentTarget }); }}>•••</button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {table.fields.length === 0 ? <p className="content-empty">{`${table.name} has no fields yet.${canWrite ? ' Add field makes the first one.' : ''}`}</p> : null}
          <p className="fields-banner" role="note">
            {access.served
              ? `Read and write follow the endpoints that serve ${table.name}: an open one lets anyone in, one that needs sign-in takes an app user's token from Users and tokens${owner === '' ? '' : `, and "The owner" compares ${owner} with that token's user`}. Who can write is set on those endpoints in Mocks, not per field. Nobody also keeps a field out of GraphQL and realtime events.`
              : `No endpoint serves ${table.name}, so no app can read or write its fields yet. Add one in Mocks.`}
          </p>
        </div>
      </TableViewPanel>

      <ContextMenu label={menu === null ? 'Field actions' : `Actions for ${menu.field.name}`} position={menu?.position ?? null} items={menu === null ? [] : menuItems(menu.field)} returnFocus={menu?.trigger ?? null} onClose={() => { setMenu(null); }} />
      {mode === null ? null : (
        <FieldDialog
          key={mode.kind === 'add' ? 'add' : `${mode.kind}:${mode.field.name}`}
          mode={mode}
          others={others}
          busy={flow.busy}
          error={flow.error}
          onCancel={() => { setMode(null); flow.cancel(); }}
          onSave={save}
        >
          {lossDialog}
        </FieldDialog>
      )}
      {removing !== null && flow.lost === null ? (
        <LossConfirm
          title={`Remove ${removing.field.name}?`}
          confirmLabel="Remove field"
          busy={flow.busy}
          onCancel={() => { setRemoving(null); }}
          onConfirm={() => { const field = removing.field; start((confirm) => adminSend(api, backend, 'DELETE', fieldPath(field, confirm)), `Removed ${field.name} from ${table.name}.`); }}
        >
          <p>
            The field <strong>{removing.field.name}</strong> disappears from {table.name} and from its endpoints. If records have a value in it, you see how many before anything is deleted.
          </p>
          <ErrorNote error={flow.error} />
        </LossConfirm>
      ) : null}
      {mode === null ? lossDialog : null}
    </section>
  );
}

