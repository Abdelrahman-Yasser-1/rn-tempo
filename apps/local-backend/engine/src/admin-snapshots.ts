import type { AdminRoute } from './admin.ts';
import { jsonReply, problemReply, readJson, type Reply } from './http.ts';
import { SnapshotError, type SnapshotShelf } from './snapshots.ts';
import type { SeedReset, SnapshotInfo, SnapshotRestore } from './shared/admin-api.ts';

/**
 * Named snapshots (screen D9): the list (any role that can read), saving and restoring one and "Reset to seed"
 * (editor: the same changes an editor can already make, and each saves an automatic snapshot first), and deleting one
 * (admin: it is a backup). Downloading the whole archive stays `GET /snapshot`.
 */
export function adminSnapshotRoutes(shelf: SnapshotShelf, errorReply: (error: unknown) => Reply): AdminRoute[] {
  const failed = (error: unknown): Reply => (error instanceof SnapshotError ? problemReply(error.status, { detail: error.message }) : errorReply(error));
  return [
    { method: 'GET', pattern: '/snapshots', handler: () => jsonReply(200, { snapshots: shelf.list() satisfies SnapshotInfo[] }) },
    {
      method: 'POST',
      pattern: '/snapshots',
      handler: async (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const name = typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { name?: unknown }).name : undefined;
        try {
          return jsonReply(201, (await shelf.create(name)) satisfies SnapshotInfo);
        } catch (error) {
          return failed(error);
        }
      },
    },
    {
      method: 'POST',
      pattern: '/snapshots/:id/restore',
      handler: async (_ctx, params) => {
        try {
          return jsonReply(200, (await shelf.restore(params.id ?? '')) satisfies SnapshotRestore);
        } catch (error) {
          return failed(error);
        }
      },
    },
    {
      method: 'DELETE',
      pattern: '/snapshots/:id',
      handler: async (_ctx, params) => ((await shelf.remove(params.id ?? '')) ? jsonReply(200, { ok: true }) : problemReply(404, { detail: `No snapshot "${params.id ?? ''}".` })),
    },
    {
      method: 'POST',
      pattern: '/reset-to-seed',
      handler: async () => {
        try {
          return jsonReply(200, (await shelf.resetToSeed()) satisfies SeedReset);
        } catch (error) {
          return failed(error);
        }
      },
    },
  ];
}
