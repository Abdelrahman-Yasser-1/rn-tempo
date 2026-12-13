import type { BackendStatus, MediaItem, MediaUsage, MediaUse } from '../api/types';
import { formatBytes } from '../lib/format';

const plural = (count: number, one: string, many = `${one}s`) => `${String(count)} ${count === 1 ? one : many}`;

/** The path files are served under, from one file's URL: `/media/abc…` gives `/media`. */
export function servedBase(item: MediaItem): string {
  const end = item.url.lastIndexOf(item.id);
  const base = end < 0 ? item.url : item.url.slice(0, end);
  return base.replace(/\/+$/, '') || '/';
}

/** The header line: `37 files · 48 MB · served at /media`. Parts not known yet are left out. */
export function mediaSummary(usage: MediaUsage | undefined, first: MediaItem | undefined): string {
  return [usage === undefined ? null : plural(usage.files, 'file'), usage === undefined ? null : formatBytes(usage.bytes), first === undefined ? null : `served at ${servedBase(first)}`]
    .filter((part) => part !== null)
    .join(' · ');
}

/** The address an app on this computer loads the file from: the backend's own origin before a path URL. */
export function fileAddress(backend: BackendStatus, item: MediaItem): string {
  return item.url.startsWith('/') && backend.scheme !== null && backend.port !== null ? `${backend.scheme}://localhost:${String(backend.port)}${item.url}` : item.url;
}

/** Where a "Used by" row points: the table or content type, then the record and the field that holds the file. */
export function usageParts(use: MediaUse): Readonly<{ place: string; what: string }> {
  if (use.kind === 'record') return { place: use.collection, what: `${use.label ?? `record ${String(use.id)}`} · ${use.field}` };
  const locales = use.locales.length > 1 ? ` (${use.locales.join(', ')})` : '';
  return { place: `${use.type} (content)`, what: `${use.title ?? `entry ${String(use.id)}`} · ${use.field}${locales}` };
}

/** The accessible name of a "Used by" row's button, which opens that table or the content entries. */
export function usageOpenLabel(use: MediaUse): string {
  return use.kind === 'record' ? `Open the ${use.collection} table, record ${String(use.id)}` : `Open the content entries, ${use.type} entry ${String(use.id)}`;
}

/** What the delete confirmation says: the file, its size, and how many records and entries still point at it. */
export function deleteWarning(item: MediaItem, uses: number | undefined): string {
  const head = `${item.originalName} (${formatBytes(item.size)}) is deleted for good.`;
  if (uses === undefined) return `${head} Records and entries that point at it will show a missing file.`;
  if (uses === 0) return `${head} No record or entry points at it.`;
  return `${head} ${uses === 1 ? '1 record or entry points' : `${String(uses)} records and entries point`} at it and will show a missing file.`;
}
