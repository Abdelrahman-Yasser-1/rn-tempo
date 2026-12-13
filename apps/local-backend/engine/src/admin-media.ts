import type { AdminRoute } from './admin.ts';
import { modelOf } from './content.ts';
import type { Engine } from './engine.ts';
import { jsonReply, problemReply } from './http.ts';
import { downloadReply, MEDIA_ID, uploadFailure, uploadJson, type MediaRecord } from './media.ts';
import type { MediaItem, MediaPage, MediaUsage, MediaUse, MediaUsedBy } from './shared/admin-api.ts';

const number = (raw: string | null, fallback: number, max: number): number => (raw !== null && /^\d{1,9}$/.test(raw) ? Math.min(Number(raw), max) : fallback);

/**
 * Every record and content entry that points at a stored file (D6 "Used by"). Records are found with one equality
 * query per `media` field; content entries are read per type that has a `media` field.
 */
export function mediaUsedBy(engine: Engine, id: string): MediaUse[] {
  const uses: MediaUse[] = [];
  for (const collection of engine.store.appliedSchema()) {
    const text = collection.fields.find((field) => field.type === 'string');
    for (const field of collection.fields.filter((candidate) => candidate.type === 'media')) {
      for (const row of engine.store.list(collection.name, { where: [{ field: field.name, value: id }] }).rows) {
        const label = text === undefined ? null : row[text.name];
        uses.push({ kind: 'record', collection: collection.name, id: row.id, field: field.name, label: typeof label === 'string' && label !== '' ? label : null });
      }
    }
  }
  for (const use of engine.content.usingMedia(modelOf(engine.definition), id)) {
    uses.push({ kind: 'entry', type: use.entry.type, id: use.entry.id, field: use.field, title: use.title, status: use.entry.status, locales: use.locales });
  }
  return uses;
}

/** Admin routes for the Media tab: list, get, upload, preview/download, delete, storage used, and who uses a file. */
export function adminMediaRoutes(engine: Engine): AdminRoute[] {
  const media = engine.media;
  const show = (record: MediaRecord): MediaItem & MediaRecord => ({ ...record, url: engine.mediaUrl(record.id) });
  const missing = (id: string | undefined): ReturnType<typeof problemReply> => problemReply(404, { detail: `No media with id '${id ?? ''}'.` });
  return [
    // `usage` is listed before `:id` so it is not read as an id.
    { method: 'GET', pattern: '/media/usage', handler: () => jsonReply(200, { ...media.usage(), maxBytes: engine.definition.media.maxBytes } satisfies MediaUsage) },
    {
      method: 'GET',
      pattern: '/media',
      handler: (ctx) => {
        const skip = number(ctx.query.get('skip'), 0, 10_000_000);
        const limit = Math.max(number(ctx.query.get('limit'), 50, 500), 1);
        const type = ctx.query.get('type') ?? undefined;
        const q = ctx.query.get('q') ?? undefined;
        const found = media.list({ skip, limit, ...(type === undefined ? {} : { type }), ...(q === undefined ? {} : { q }) });
        return jsonReply(200, { items: found.items.map(show), total: found.total, skip, limit } satisfies MediaPage);
      },
    },
    {
      method: 'POST',
      pattern: '/media',
      handler: async (ctx) => {
        try {
          const records = await media.receive(ctx, { maxBytes: engine.definition.media.maxBytes, multiple: true, uploadedBy: undefined });
          const files = records.map((record) => media.describe(record, engine.mediaUrl(record.id)));
          return uploadJson(files, files.length > 1 || ctx.query.get('multiple') === 'true');
        } catch (error) {
          return uploadFailure(error);
        }
      },
    },
    {
      method: 'GET',
      pattern: '/media/:id',
      handler: (_ctx, params) => {
        const record = media.get(params.id ?? '');
        return record === undefined ? missing(params.id) : jsonReply(200, show(record));
      },
    },
    {
      method: 'GET',
      pattern: '/media/:id/used-by',
      handler: (_ctx, params) => {
        const record = media.get(params.id ?? '');
        return record === undefined ? missing(params.id) : jsonReply(200, { uses: mediaUsedBy(engine, record.id) } satisfies MediaUsedBy);
      },
    },
    { method: 'GET', pattern: '/media/:id/file', handler: (ctx, params) => (MEDIA_ID.test(params.id ?? '') ? downloadReply(media, params.id ?? '', ctx.headers) : missing(params.id)) },
    {
      method: 'DELETE',
      pattern: '/media/:id',
      handler: (_ctx, params) => {
        const record = media.get(params.id ?? '');
        if (record === undefined) return missing(params.id);
        media.remove(record.id);
        return jsonReply(200, show(record));
      },
    },
  ];
}
