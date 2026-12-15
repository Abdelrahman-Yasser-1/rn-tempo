import { useContext, useRef, useState, type KeyboardEvent } from 'react';

import type { BackendStatus, CollectionDef } from '../api/types';
import { EmptyState } from '../components';
import { GuideContext } from '../guide/context';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { atLeast } from '../api/team';
import { useRole, Write } from '../hooks/team';
import { ErrorNote } from '../ui/bits';
import { ContentEntries } from './ContentEntries';
import { MediaScreen } from './MediaScreen';
import { NewTableDialog } from './TableDialogs';
import { TablesScreen } from './TablesScreen';
import { UsersScreen } from './UsersScreen';

import './content.css';
import { Skeleton } from '../ui/Skeleton';

/** A part of the Content place: one table, Users and tokens, or one of the parts that still draw their earlier screens. */
type Part = Readonly<{ kind: 'table'; name: string }> | Readonly<{ kind: 'users' | 'media' | 'entries' }>;
const OTHER_PARTS = [
  { group: 'Entries', kind: 'entries', label: 'Content' },
  { group: 'Sign-in', kind: 'users', label: 'Users and tokens' },
  { group: 'Files', kind: 'media', label: 'Media' },
] as const;
const same = (a: Part, b: Part) => a.kind === b.kind && (a.kind !== 'table' || (b.kind === 'table' && a.name === b.name));

/** The section list: tables first, then entries, sign-in and files, as in the design (D1). Arrow keys move between items. */
function Sections({ tables, current, onChoose, onNewTable }: Readonly<{ tables: readonly CollectionDef[]; current: Part | null; onChoose: (part: Part) => void; onNewTable: () => void }>) {
  const nav = useRef<HTMLElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    const items = [...(nav.current?.querySelectorAll<HTMLButtonElement>('button.content-section') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    items[(index + step + items.length) % items.length]?.focus();
  };
  const item = (part: Part, label: string, count?: number) => (
    <li key={part.kind === 'table' ? `table:${part.name}` : part.kind}>
      <button type="button" className="content-section" aria-label={count === undefined ? undefined : `${label}, ${String(count)} ${count === 1 ? 'record' : 'records'}`} aria-current={current !== null && same(part, current) ? 'page' : undefined} onClick={() => { onChoose(part); }}>
        <span>{label}</span>
        {count === undefined ? null : <span className="content-count">{count}</span>}
      </button>
    </li>
  );
  return (
    <nav ref={nav} className="content-sections" aria-label="Content sections" onKeyDown={onKeyDown}>
      <div className="content-sections-head">
        <h2>Content</h2>
        <Write>
          <button type="button" className="ghost content-add" aria-label="New table" onClick={onNewTable}>+</button>
        </Write>
      </div>
      <h3 className="content-group" id="content-group-tables">Tables</h3>
      <ul aria-labelledby="content-group-tables">{tables.map((table) => item({ kind: 'table', name: table.name }, table.name, table.rows ?? 0))}</ul>
      {OTHER_PARTS.map((part) => (
        <div key={part.kind}>
          <h3 className="content-group" id={`content-group-${part.kind}`}>{part.group}</h3>
          <ul aria-labelledby={`content-group-${part.kind}`}>{item({ kind: part.kind }, part.label)}</ul>
        </div>
      ))}
    </nav>
  );
}

function RunningContent({ backend, initialTable }: Readonly<{ backend: BackendStatus; initialTable?: string }>) {
  const collections = useAdminQuery<CollectionDef[]>(backend.path, '/collections');
  const refresh = useRefresh(backend.path);
  const showGuide = useContext(GuideContext);
  const canWrite = atLeast(useRole(), 'editor');
  const [chosen, setChosen] = useState<Part | null>(initialTable === undefined ? null : { kind: 'table', name: initialTable });
  const [adding, setAdding] = useState(false);
  const tables = collections.data ?? [];
  const firstTable = tables[0];
  const fallback: Part | null = firstTable === undefined ? null : { kind: 'table', name: firstTable.name };
  const current = chosen === null || (chosen.kind === 'table' && !tables.some((table) => table.name === chosen.name)) ? fallback : chosen;
  const table = current?.kind === 'table' ? tables.find((item) => item.name === current.name) : undefined;

  let body: React.ReactNode;
  if (collections.isError) body = <ErrorNote error={collections.error} />;
  else if (collections.data === undefined) body = <Skeleton label="Reading the tables" variant="list" />;
  else if (current?.kind === 'users') body = <UsersScreen backend={backend.path} />;
  else if (current?.kind === 'media') body = <MediaScreen backend={backend} onOpen={(use) => { setChosen(use.kind === 'record' ? { kind: 'table', name: use.collection } : { kind: 'entries' }); }} />;
  else if (current?.kind === 'entries') body = <ContentEntries backend={backend.path} />;
  else if (table !== undefined) body = <TablesScreen key={table.name} backend={backend.path} table={table} tables={tables.map((item) => item.name)} />;
  else {
    body = (
      <EmptyState
        title="No tables yet"
        text="A table holds the records your app reads and writes, like products or orders. Its endpoints serve them."
        {...(canWrite ? { primaryAction: { label: 'New table', onClick: () => { setAdding(true); } } } : {})}
        secondaryAction={{ label: 'Learn more', onClick: () => { showGuide('data'); } }}
      />
    );
  }

  return (
    <div className="content-place">
      <Sections tables={tables} current={current} onChoose={setChosen} onNewTable={() => { setAdding(true); }} />
      <div className="content-main">{body}</div>
      {adding ? (
        <NewTableDialog
          backend={backend.path}
          onClose={() => { setAdding(false); }}
          onCreated={(name) => {
            setAdding(false);
            setChosen({ kind: 'table', name });
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * The Content place (Night Yard D1, D2, D5): tables, entries, users and media of one backend. Its data comes from the
 * engine's admin API, so a stopped backend shows one line; the shell's notice above it has Start. `initialTable` opens
 * on that table, as when a Mocks route asks for its table.
 */
export function ContentPlace({ backend, initialTable }: Readonly<{ backend: BackendStatus; initialTable?: string }>) {
  if (backend.state !== 'running') {
    return (
      <div className="content-stopped">
        <h2>Content</h2>
        <p>{`Tables, users, media and content are read from ${backend.name} while it runs. Start it to see and edit them.`}</p>
      </div>
    );
  }
  return <RunningContent backend={backend} {...(initialTable === undefined ? {} : { initialTable })} />;
}
