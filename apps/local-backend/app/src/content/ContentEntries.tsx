import { useContext, useRef, useState, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import type { ContentConfig, ContentTypeDef, EntryPage, EntryStatus } from '../api/types';
import { ConfirmDialog, EmptyState } from '../components';
import { TabPanel, Tabs, type TabLabels } from '../components/Tabs';
import { GuideContext } from '../guide/context';
import { Tip } from '../guide/Tip';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useRole, Write } from '../hooks/team';
import { useLossFlow } from '../hooks/useLossFlow';
import { labelOf, whenText } from '../lib/content';
import { ContentTypeDialog } from '../tabs/ContentTypeDialog';
import { ConfirmDialog as LossConfirm } from '../ui/ConfirmDialog';
import { LossDialog } from '../ui/LossDialog';
import { ErrorNote } from '../ui/bits';
import { ContentTypeView } from './ContentTypeView';
import { directionOf, missingLocales, typeSummary } from './entries';
import { EntryLoader, EntryStatusChip } from './EntryPanel';

import './entries.css';
import { Skeleton } from '../ui/Skeleton';

/** How often the entries are read again, so a scheduled entry turns Published on its own. */
const REFRESH_MS = 5000;
type View = 'entries' | 'type';
const VIEW_TITLES: Record<View, string> = { entries: 'Entries', type: 'Fields and locales' };
const LABELS: TabLabels = {
  list: 'Content type views',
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

/** The entry beside the list: its id (`null` while new) and a count, so reopening starts afresh. */
type Opened = Readonly<{ entryId: number | null; n: number }>;
/** Where the editor goes next: an entry, a new entry, or away (`null`). */
type Target = number | 'new' | null;

const entryName = (entry: { id: number; title: string | null; slug: string | null }): string => entry.title ?? entry.slug ?? `Entry ${String(entry.id)}`;

/** One type's entries: the filters, the list and the editor beside it. */
function EntriesView({ backend, type, config, canWrite, current, onOpen }: Readonly<{ backend: string; type: ContentTypeDef; config: ContentConfig; canWrite: boolean; current: number | null; onOpen: (target: Target) => void }>) {
  const [status, setStatus] = useState<'' | EntryStatus>('');
  const [q, setQ] = useState('');
  const route = `/content/entries?type=${encodeURIComponent(type.name)}&limit=200${status === '' ? '' : `&status=${status}`}${q === '' ? '' : `&q=${encodeURIComponent(q)}`}`;
  const page = useAdminQuery<EntryPage>(backend, route, { refetchInterval: REFRESH_MS });
  const items = page.data?.items ?? [];
  const full = type.singleton === true && (type.entries ?? 0) > 0;

  return (
    <>
      <div className="content-filters">
        <label>
          <span className="sr-only">Status</span>
          <select aria-label="Status" value={status} onChange={(event) => { setStatus(event.target.value as '' | EntryStatus); }}>
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="scheduled">Scheduled</option>
          </select>
        </label>
        <label className="grow">
          <span className="sr-only">Search entries</span>
          <input type="search" placeholder="Search by title or slug" value={q} onChange={(event) => { setQ(event.target.value); }} />
        </label>
        {page.data !== undefined && page.data.total > items.length ? <span className="content-sort-note">{`${String(items.length)} of ${String(page.data.total)}`}</span> : null}
      </div>
      {full && canWrite ? <p className="muted content-line">This type holds one entry. Edit it, or delete it to start again.</p> : null}
      <ErrorNote error={page.error} />
      <div className="content-scroll" data-scroll-x>
        {page.data === undefined ? (
          page.isError ? null : <Skeleton label="Reading the entries" variant="list" />
        ) : items.length === 0 ? (
          <p className="content-empty">{status === '' && q === '' ? (canWrite ? 'No entries yet. Choose New entry to write the first one.' : 'No entries yet.') : 'No entry matches.'}</p>
        ) : (
          <table className="users-table entries-table" aria-label={`Entries of ${labelOf(type)}`}>
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Languages</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {items.map((entry) => {
                const missing = missingLocales(type, config, entry);
                const name = entryName(entry);
                return (
                  <tr key={entry.id} className={current === entry.id ? 'on' : undefined} aria-current={current === entry.id ? 'true' : undefined}>
                    <td>
                      <button type="button" className="entries-open" dir="auto" aria-label={`Open ${name}`} onClick={() => { onOpen(entry.id); }}>{name}</button>
                      {entry.slug !== null && entry.title !== null ? <span className="entries-slug">{entry.slug}</span> : null}
                    </td>
                    <td>
                      <EntryStatusChip status={entry.status} />
                      {entry.status === 'scheduled' && entry.publishAt !== null ? <span className="muted"> <time dateTime={entry.publishAt}>{whenText(entry.publishAt)}</time></span> : null}
                    </td>
                    <td>
                      {type.localized === true ? (
                        <span className="entries-langs">
                          {entry.locales.map((code) => <span key={code} className="content-chip" dir={directionOf(code)}>{code}</span>)}
                          {missing.length > 0 ? <span className="muted">{`missing: ${missing.join(', ')}`}</span> : null}
                        </span>
                      ) : (
                        <span className="muted">{`${config.defaultLocale} only`}</span>
                      )}
                    </td>
                    <td className="v">
                      <time dateTime={entry.updatedAt}>{whenText(entry.updatedAt)}</time>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

/**
 * Content entries and content types (Night Yard D1, D7): a type's entries with the entry editor beside them (locales,
 * right to left, draft, publish, schedule and versions), and the type's fields and the backend's locales.
 */
export function ContentEntries({ backend }: Readonly<{ backend: string }>) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const showGuide = useContext(GuideContext);
  const canWrite = atLeast(useRole(), 'editor');
  const config = useAdminQuery<ContentConfig>(backend, '/content/config');
  const types = useAdminQuery<ContentTypeDef[]>(backend, '/content/types');
  const [chosen, setChosen] = useState<string | null>(null);
  const [view, setView] = useState<View>('entries');
  const [opened, setOpened] = useState<Opened | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState<{ then: () => void } | null>(null);
  const [typeDialog, setTypeDialog] = useState<'new' | 'edit' | null>(null);
  const [dropping, setDropping] = useState(false);
  const typeNav = useRef<HTMLElement>(null);

  const list = types.data ?? [];
  const type = list.find((item) => item.name === chosen) ?? list[0];
  const drop = useLossFlow(
    (confirm) => adminSend(api, backend, 'DELETE', `/content/types/${encodeURIComponent(type?.name ?? '')}${confirm ? '?confirm=true' : ''}`),
    () => {
      setDropping(false);
      setChosen(null);
      close();
      void refresh();
    },
  );

  function close() {
    setOpened(null);
    setCurrent(null);
    setDirty(false);
  }
  /** Runs a step that leaves the open entry, asking first when it has unsaved changes. */
  const leave = (then: () => void) => {
    if (dirty) setLeaving({ then });
    else then();
  };
  const go = (target: Target) => {
    if (target === null) { close(); return; }
    setDirty(false);
    setCurrent(target === 'new' ? null : target);
    setOpened((now) => ({ entryId: target === 'new' ? null : target, n: (now?.n ?? 0) + 1 }));
  };
  const requestOpen = (target: Target) => {
    if (target !== 'new' && target !== null && opened !== null && target === current) return;
    leave(() => { go(target); });
  };
  const choose = (name: string) => {
    if (name === type?.name) return;
    leave(() => { close(); setChosen(name); });
  };
  const onTypeKey = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    const buttons = [...(typeNav.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  };

  if (types.isError || config.isError) return <div className="content-legacy"><ErrorNote error={types.error ?? config.error} /></div>;
  if (types.data === undefined || config.data === undefined) return <Skeleton label="Reading the content" variant="list" />;
  const settings = config.data;

  const typeDialogs = (
    <>
      {typeDialog === null ? null : (
        <ContentTypeDialog
          backend={backend}
          {...(typeDialog === 'edit' && type !== undefined ? { type } : {})}
          onClose={() => { setTypeDialog(null); }}
          onSaved={(name) => {
            setTypeDialog(null);
            if (typeDialog === 'new') { close(); setChosen(name); setView('entries'); }
            void refresh();
          }}
        />
      )}
    </>
  );

  if (type === undefined) {
    return (
      <section className="content-table" aria-label="Content entries">
        <EmptyState
          title="No content types yet"
          text="A content type is a kind of page or message you write, such as an announcement or an FAQ. Each entry can be translated and published when you are ready."
          {...(canWrite ? { primaryAction: { label: 'New content type', onClick: () => { setTypeDialog('new'); } } } : {})}
          secondaryAction={{ label: 'Learn more', onClick: () => { showGuide('data'); } }}
        />
        {typeDialogs}
      </section>
    );
  }

  const full = type.singleton === true && (type.entries ?? 0) > 0;
  const tabs = (['entries', 'type'] as const).map((id) => ({ id, title: id === 'entries' ? `${VIEW_TITLES[id]} ${String(type.entries ?? 0)}` : VIEW_TITLES[id] }));

  return (
    <div className="content-split">
      <section className="content-table" aria-labelledby="entries-title">
        <header className="content-head">
          <div>
            <h2 id="entries-title">{labelOf(type)}</h2>
            <p className="content-sub">{typeSummary(type, settings)}</p>
          </div>
          <div className="content-actions">
            {view === 'entries' ? (
              <Write><button type="button" className="primary" disabled={full} title={full ? 'This type holds one entry.' : undefined} onClick={() => { requestOpen('new'); }}>New entry</button></Write>
            ) : (
              <>
                <Write><button type="button" className="ghost bad" onClick={() => { setDropping(true); }}>Delete type</button></Write>
                <Write><button type="button" className="primary" onClick={() => { setTypeDialog('edit'); }}>Edit type</button></Write>
              </>
            )}
          </div>
        </header>
        <nav ref={typeNav} className="entries-types" aria-label="Content types" onKeyDown={onTypeKey}>
          {list.map((item) => (
            <button key={item.name} type="button" aria-current={item.name === type.name ? 'page' : undefined} aria-label={`${labelOf(item)}, ${String(item.entries ?? 0)} ${item.entries === 1 ? 'entry' : 'entries'}`} onClick={() => { choose(item.name); }}>
              <span>{labelOf(item)}</span>
              <span className="content-count">{item.entries ?? 0}</span>
            </button>
          ))}
          <Write><button type="button" className="ghost entries-new-type" onClick={() => { setTypeDialog('new'); }}>+ New type</button></Write>
        </nav>
        <Tip id="content-entries" screen="data">Choose an entry to edit it beside the list. Each language has its own tab, and Arabic or Hebrew text is typed right to left. ⌘S saves a draft.</Tip>
        <div className="entries-tabs">
          <Tabs
            id="content-entries"
            variant="segmented"
            fixed
            tabs={tabs}
            activeId={view}
            labels={LABELS}
            onActivate={(id) => { setView(id as View); }}
            onClose={none}
            onPin={none}
            onReorder={none}
          />
        </div>
        <TabPanel groupId="content-entries" tabId="entries" active={view === 'entries'}>
          {view === 'entries' ? <EntriesView key={type.name} backend={backend} type={type} config={settings} canWrite={canWrite} current={current} onOpen={requestOpen} /> : null}
        </TabPanel>
        <TabPanel groupId="content-entries" tabId="type" active={view === 'type'}>
          {view === 'type' ? <ContentTypeView key={type.name} backend={backend} type={type} config={settings} canWrite={canWrite} onEditType={() => { setTypeDialog('edit'); }} /> : null}
        </TabPanel>
        {typeDialogs}
        <ConfirmDialog
          open={leaving !== null}
          title={current === null ? 'Discard the new entry?' : `Discard changes to entry ${String(current)}?`}
          description="What you typed is not saved."
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          danger
          onCancel={() => { setLeaving(null); }}
          onConfirm={() => { const then = leaving?.then; setLeaving(null); setDirty(false); then?.(); }}
        />
        {dropping && drop.lost === null ? (
          <LossConfirm title={`Delete the content type ${labelOf(type)}?`} confirmLabel="Delete type" busy={drop.busy} onCancel={() => { setDropping(false); }} onConfirm={() => { void drop.start(); }}>
            <p>
              The type <strong>{labelOf(type)}</strong>, its fields and its {type.entries ?? 0} {type.entries === 1 ? 'entry' : 'entries'} are deleted. Anything published disappears from the public API.
            </p>
            <ErrorNote error={drop.error} />
          </LossConfirm>
        ) : null}
        {drop.lost === null ? null : <LossDialog message={drop.lost.message} items={drop.lost.items} busy={drop.busy} onConfirm={() => void drop.confirm()} onCancel={() => { drop.cancel(); setDropping(false); }} />}
      </section>
      {opened === null ? null : (
        <EntryLoader
          key={`${type.name}:${String(opened.n)}`}
          backend={backend}
          type={type}
          config={settings}
          entryId={opened.entryId}
          canWrite={canWrite}
          onDirty={setDirty}
          onSaved={(entry) => { setCurrent(entry.id); void refresh(); }}
          onDeleted={() => { close(); void refresh(); }}
          onClose={() => { requestOpen(null); }}
        />
      )}
    </div>
  );
}
