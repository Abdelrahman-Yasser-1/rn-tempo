import type { AdminClient } from './admin-client.ts';

/** Writes this close together belong to one batch, undone by one snapshot. */
export const BATCH_GAP_MS = 60_000;

/** The batch a change belongs to: the automatic snapshot saved before its first change. Restoring it undoes them all. */
export interface WriteBatch {
  snapshot: string;
  startedAt: string;
}

export class SnapshotFailed extends Error {}

/**
 * Saves an automatic snapshot before the first change of each batch (research §2.3: "an agent mistake is one click to
 * undo"). A batch ends after `gap` milliseconds with no change. If the snapshot can't be saved, the change does not run.
 */
export class BatchTracker {
  private current: { batch: WriteBatch; lastAt: number } | undefined;
  private pending: Promise<WriteBatch> | undefined;
  private readonly now: () => number;
  private readonly gap: number;

  constructor(options: { now?: () => number; gap?: number } = {}) {
    this.now = options.now ?? Date.now;
    this.gap = options.gap ?? BATCH_GAP_MS;
  }

  /** The batch for a change that is about to run, saving its snapshot first when a new batch starts. */
  async before(api: AdminClient, tool: string): Promise<WriteBatch> {
    const now = this.now();
    if (this.current !== undefined && now - this.current.lastAt <= this.gap) {
      this.current.lastAt = now;
      return this.current.batch;
    }
    this.pending ??= this.start(api, tool).finally(() => {
      this.pending = undefined;
    });
    return this.pending;
  }

  /** The batch that is still open, if any. */
  get open(): WriteBatch | undefined {
    return this.current !== undefined && this.now() - this.current.lastAt <= this.gap ? this.current.batch : undefined;
  }

  private async start(api: AdminClient, tool: string): Promise<WriteBatch> {
    const answer = await api('POST', '/snapshots', { name: `Before agent changes (${tool})`, automatic: true });
    const id = typeof answer.body === 'object' && answer.body !== null ? (answer.body as { id?: unknown }).id : undefined;
    if (answer.status >= 400 || typeof id !== 'string') {
      const detail = typeof answer.body === 'object' && answer.body !== null ? (answer.body as { detail?: unknown }).detail : undefined;
      throw new SnapshotFailed(`Could not save a snapshot first, so nothing was changed${typeof detail === 'string' ? `: ${detail}` : '.'}`);
    }
    const batch = { snapshot: id, startedAt: new Date(this.now()).toISOString() };
    this.current = { batch, lastAt: this.now() };
    return batch;
  }
}
