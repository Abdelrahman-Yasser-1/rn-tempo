import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi, useCapabilities } from '../api/context';
import { atLeast } from '../api/team';
import type { BackendStatus, MediaItem, MediaPage, MediaUsage, MediaUse, MediaUsedBy, UploadProgress, UploadSummary } from '../api/types';
import { ConfirmDialog, useToast } from '../components';
import { Tip } from '../guide/Tip';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { useRole, Write } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { formatBytes } from '../lib/format';
import { iconLabel, MEDIA_FILTERS, previewKind } from '../lib/media';
import { Thumb } from '../tabs/Media';
import { CopyButton } from '../ui/CopyButton';
import { ErrorNote } from '../ui/bits';
import { deleteWarning, fileAddress, mediaSummary, usageOpenLabel, usageParts } from './mediaFiles';
import { day } from './users';
import { Skeleton } from '../ui/Skeleton';

const LIMIT = 60;

/**
 * Upload with the button or by dropping files on the window. Rust keeps the dropped paths and sends progress as
 * events, so both arrive here through the api's listeners. `onDone` hears each finished batch.
 */
function useUploads(backend: string, onDone: (summary: UploadSummary) => void) {
  const api = useApi();
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const finished = (summary: UploadSummary | null) => {
    setProgress(null);
    if (summary !== null) done.current(summary);
  };
  const upload = useMutation({ mutationFn: () => api.uploadMedia(backend), onSuccess: finished });
  const dropped = useMutation({ mutationFn: () => api.uploadDropped(backend), onSuccess: finished });
  const drop = useRef(dropped.mutate);
  useEffect(() => {
    drop.current = dropped.mutate;
  });
  useEffect(() => {
    const offs: (() => void)[] = [];
    let gone = false;
    const keep = (off: () => void) => {
      if (gone) off();
      else offs.push(off);
    };
    void api.onDropped(() => { drop.current(); }).then(keep);
    void api.onUpload((event) => { setProgress(event); }).then(keep);
    return () => {
      gone = true;
      for (const off of offs) off();
    };
  }, [api]);
  return { progress, upload, dropped };
}

/** One file in the grid: a preview for images, the type's short name for anything else, then name and size. */
function FileCard({ backend, item, selected, onSelect }: Readonly<{ backend: string; item: MediaItem; selected: boolean; onSelect: () => void }>) {
  const label = iconLabel(item.mime, item.originalName);
  return (
    <button type="button" className="media-file" aria-pressed={selected} aria-label={`${item.originalName}, ${label}, ${formatBytes(item.size)}`} title={item.originalName} onClick={onSelect}>
      <span className="media-file-preview">
        {previewKind(item.mime, item.size) === 'image' ? <Thumb backend={backend} item={item} /> : <span className="thumb icon" aria-hidden="true">{label}</span>}
      </span>
      <span className="media-file-name">{item.originalName}</span>
      <span className="media-file-meta">{`${formatBytes(item.size)} · ${label}`}</span>
    </button>
  );
}

/** The records and entries that point at the file: each row opens its table, or the content entries. */
function UsedBy({ query, onOpen }: Readonly<{ query: { data?: MediaUsedBy | undefined; error: unknown; isError: boolean }; onOpen: (use: MediaUse) => void }>) {
  const uses = query.data?.uses;
  return (
    <>
      <h4 className="media-label" id="media-used-by">{uses === undefined ? 'Used by' : `Used by · ${String(uses.length)}`}</h4>
      {query.isError ? <ErrorNote error={query.error} /> : uses === undefined ? (
        <p className="muted" role="status">Looking for records that use it…</p>
      ) : uses.length === 0 ? (
        <p className="muted media-none">No record or content entry points at this file.</p>
      ) : (
        <ul className="media-uses" aria-labelledby="media-used-by">
          {uses.map((use) => {
            const parts = usageParts(use);
            return (
              <li key={`${use.kind}:${use.kind === 'record' ? use.collection : use.type}:${String(use.id)}:${use.field}`}>
                <button type="button" className="media-use" aria-label={usageOpenLabel(use)} onClick={() => { onOpen(use); }}>
                  <span className="media-use-text"><b>{parts.place}</b>{` · ${parts.what}`}</span>
                  <span className="muted" aria-hidden="true">→</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** The selected file beside the grid: a preview, its details, where it is served, what uses it, and its actions. */
function FileInspector({ backend, item, usedBy, onOpen, onDelete, onClose }: Readonly<{
  backend: BackendStatus; item: MediaItem; usedBy: { data?: MediaUsedBy | undefined; error: unknown; isError: boolean }; onOpen: (use: MediaUse) => void; onDelete: () => void; onClose: () => void;
}>) {
  const api = useApi();
  const [saved, setSaved] = useState<string | null>(null);
  const download = useMutation({ mutationFn: () => api.downloadMedia(backend.path, item.id), onSuccess: (path) => { if (path !== null) setSaved(path); } });
  return (
    <aside className="content-record media-inspector" aria-label={`File ${item.originalName}`} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}>
      <div className="content-record-head">
        <h3 className="mono" title={item.originalName}>{item.originalName}</h3>
        <span className="grow" />
        <button type="button" className="ghost content-icon" aria-label="Close the file details" onClick={onClose}>×</button>
      </div>
      <div className="content-record-body media-inspector-body">
        <div className="media-big"><Thumb key={item.id} backend={backend.path} item={item} /></div>
        <dl className="media-facts">
          <dt>Type</dt><dd className="mono">{item.mime}</dd>
          <dt>Size</dt><dd>{formatBytes(item.size)}</dd>
          <dt>Added</dt><dd>{day(item.createdAt)}</dd>
          <dt>Served at</dt><dd className="mono media-url">{item.url}</dd>
        </dl>
        <UsedBy query={usedBy} onOpen={onOpen} />
        <div className="media-actions">
          <CopyButton text={fileAddress(backend, item)} label="Copy URL" />
          <button type="button" className="ghost" onClick={() => { setSaved(null); download.mutate(); }}>Download</button>
          <Write><button type="button" className="ghost bad" onClick={onDelete}>Delete…</button></Write>
        </div>
        {saved === null ? null : <p className="muted" role="status">{`Saved to ${saved}.`}</p>}
        <ErrorNote error={download.error} />
      </div>
    </aside>
  );
}

/**
 * D6: the files the backend stores, with the records and content entries that use each one. Upload (button or drop),
 * the type filter, search, previews, Copy URL, Download and Delete come from the earlier Media screen; Delete asks
 * first and names how many records still point at the file. `onOpen` takes a "Used by" row to its table or entries.
 */
export function MediaScreen({ backend, onOpen }: Readonly<{ backend: BackendStatus; onOpen: (use: MediaUse) => void }>) {
  const api = useApi();
  const { dropFiles } = useCapabilities();
  const canWrite = atLeast(useRole(), 'editor');
  const refresh = useRefresh(backend.path);
  const { addToast } = useToast();
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [deleting, setDeleting] = useState<MediaItem | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const route = `/media?limit=${String(LIMIT)}${filter === '' ? '' : `&type=${encodeURIComponent(filter)}`}${q === '' ? '' : `&q=${encodeURIComponent(q)}`}`;
  const page = useAdminQuery<MediaPage>(backend.path, route);
  const usage = useAdminQuery<MediaUsage>(backend.path, '/media/usage');
  const items = page.data?.items ?? [];
  const selected = closed ? undefined : (items.find((item) => item.id === chosen) ?? items[0]);
  const usedBy = useAdminQuery<MediaUsedBy>(backend.path, `/media/${encodeURIComponent(selected?.id ?? '')}/used-by`, { enabled: selected !== undefined });
  const deletingUses = deleting === null ? undefined : deleting.id === selected?.id ? usedBy.data?.uses.length : undefined;

  const { progress, upload, dropped } = useUploads(backend.path, (summary) => {
    if (summary.uploaded > 0) addToast({ message: `Uploaded ${summary.uploaded === 1 ? '1 file' : `${String(summary.uploaded)} files`}.` });
    setProblem(summary.failed.length > 0 ? `Not uploaded: ${summary.failed.join('; ')}` : null);
    void refresh();
  });
  const remove = useMutation({
    mutationFn: (item: MediaItem) => adminSend(api, backend.path, 'DELETE', `/media/${encodeURIComponent(item.id)}`),
    onMutate: () => { setProblem(null); },
    onSuccess: async (_answer, item) => {
      setDeleting(null);
      if (chosen === item.id) setChosen(null);
      addToast({ message: `Deleted ${item.originalName}.` });
      await refresh();
    },
    onError: (failure, item) => { setDeleting(null); setProblem(`${item.originalName} was not deleted: ${errorMessage(failure)}`); },
  });

  const choose = (item: MediaItem) => { setChosen(item.id); setClosed(false); };
  /** Arrow keys and Home/End move between files; Delete asks to delete the focused one. */
  const onGridKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const buttons = [...(grid.current?.querySelectorAll<HTMLButtonElement>('button.media-file') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') && canWrite) {
      const item = items[index];
      if (item === undefined) return;
      event.preventDefault();
      choose(item);
      setDeleting(item);
      return;
    }
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? index - 1 : null;
    if (to === null) return;
    event.preventDefault();
    buttons[Math.min(Math.max(to, 0), buttons.length - 1)]?.focus();
  };
  const filtered = filter !== '' || q !== '';
  const more = page.data !== undefined && page.data.total > items.length;

  return (
    <div className="content-split media-screen">
      <section className="content-table" aria-labelledby="media-title">
        <header className="content-head">
          <div>
            <h2 id="media-title">Media</h2>
            <p className="content-sub">{mediaSummary(usage.data, items[0])}</p>
          </div>
          <div className="content-actions">
            <Write><button type="button" className="primary" disabled={upload.isPending} onClick={() => { upload.mutate(); }}>Upload…</button></Write>
          </div>
        </header>
        <Tip id="content-media" screen="data">Your app loads each file from its URL. Used by lists the records and content entries whose media field holds the file.</Tip>
        <div className="content-filters">
          <label>
            <span className="sr-only">Type</span>
            <select aria-label="Type" value={filter} onChange={(event) => { setFilter(event.target.value); }}>
              {MEDIA_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="grow">
            <span className="sr-only">Search by name</span>
            <input type="search" placeholder="Search by name" value={q} onChange={(event) => { setQ(event.target.value); }} />
          </label>
        </div>
        {progress === null ? null : (
          <div className="content-line media-progress" role="status" aria-label="Upload progress">
            <progress max={progress.total} value={progress.sent} aria-label={`Uploading ${progress.name}`} />
            <span>{`${progress.name} (${String(progress.index + 1)} of ${String(progress.count)})`}</span>
          </div>
        )}
        {problem === null ? null : <p className="error content-line" role="alert">{problem}</p>}
        <ErrorNote error={upload.error ?? dropped.error ?? page.error} />
        <div className="content-scroll media-body">
          {page.data === undefined ? (
            page.isError ? null : <Skeleton label="Reading the files" variant="list" />
          ) : items.length === 0 ? (
            <p className="content-empty">{filtered ? 'No file matches.' : `No files yet. Choose Upload…${dropFiles ? ', or drop files anywhere in this window' : ''}.`}</p>
          ) : (
            <ul ref={grid} className="media-files" aria-label="Files" onKeyDown={onGridKey}>
              {items.map((item) => (
                <li key={item.id}>
                  <FileCard backend={backend.path} item={item} selected={item.id === selected?.id} onSelect={() => { choose(item); }} />
                </li>
              ))}
            </ul>
          )}
          {more ? <p className="muted media-more">{`Showing ${String(items.length)} of ${String(page.data.total)}. Search or pick a type to find the others.`}</p> : null}
          {items.length > 0 ? <p className="muted media-hint">{dropFiles ? 'Drop files anywhere in this window to upload them.' : 'Choose Upload… to pick files from this computer.'}</p> : null}
        </div>
      </section>
      {selected === undefined ? null : (
        <FileInspector
          key={selected.id}
          backend={backend}
          item={selected}
          usedBy={usedBy}
          onOpen={onOpen}
          onDelete={() => { setDeleting(selected); }}
          onClose={() => { setClosed(true); }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this file?"
        description={deleting === null ? '' : deleteWarning(deleting, deletingUses)}
        confirmLabel="Delete file"
        cancelLabel="Cancel"
        danger
        onCancel={() => { if (!remove.isPending) setDeleting(null); }}
        onConfirm={() => { if (deleting !== null && !remove.isPending) remove.mutate(deleting); }}
      />
    </div>
  );
}
