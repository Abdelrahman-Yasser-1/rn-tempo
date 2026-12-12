import { randomBytes } from 'node:crypto';
import { lstatSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import { z } from 'zod';

import { DATA_DIR, DATABASE_FILE, DEFINITION_FILE, ensureRealDir, readDefinitionText } from './folder.ts';
import { NotFoundError, type Manager } from './manager.ts';
import { exportSnapshot, importSnapshot } from './snapshot.ts';
import type { SeedReset, SnapshotInfo, SnapshotRestore } from './shared/admin-api.ts';

/** Snapshots a person saves. Past this, one has to be deleted first. */
export const MAX_NAMED_SNAPSHOTS = 50;
/** Automatic snapshots (before a restore or a reset) kept; the oldest go first. */
export const MAX_AUTOMATIC_SNAPSHOTS = 20;
export const MAX_SNAPSHOT_NAME = 100;
/** The folder inside `.data`. A backend archive never includes it (it takes only `.data/db.sqlite` and `.data/media`). */
export const SNAPSHOTS_DIR = 'snapshots';

const SNAPSHOT_ID = /^\d{8}T\d{6}Z-[0-9a-f]{6}$/;
/** Tables a restore leaves as they are: the schema bookkeeping and the logs of integrations, which are not data. */
const KEPT_TABLES = new Set(['_meta', '_webhook_deliveries', '_inbox', '_push_history']);

const SidecarSchema = z.strictObject({
  name: z.string().min(1).max(MAX_SNAPSHOT_NAME),
  createdAt: z.iso.datetime(),
  automatic: z.boolean(),
});

/** A snapshot that cannot be made: a bad name or the limit. The admin API answers 400 or 409. */
export class SnapshotError extends Error {
  readonly status: 400 | 409;
  constructor(status: 400 | 409, message: string) {
    super(message);
    this.name = 'SnapshotError';
    this.status = status;
  }
}

export interface SnapshotShelfOptions {
  /** Overrides the clock (tests). */
  now?: () => Date;
}

/**
 * Named snapshots of one backend, kept as `.data/snapshots/<id>.zip` (the backend archive of `snapshot.ts`) with
 * `<id>.json` beside it for the name. A restore brings back everything in the archive: the definition, `handlers/`,
 * `seed/`, the data (tables, app users, content entries) and uploaded files. It saves an automatic snapshot first, so
 * it can be undone. Sign-in sessions are cleared; logs stay. One operation runs at a time.
 */
export class SnapshotShelf {
  private readonly manager: Manager;
  private readonly now: () => Date;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(manager: Manager, options: SnapshotShelfOptions = {}) {
    this.manager = manager;
    this.now = options.now ?? ((): Date => new Date());
  }

  private get dir(): string {
    const dir = join(this.manager.engine.folder.dataDir, SNAPSHOTS_DIR);
    ensureRealDir(dir, `${DATA_DIR}/${SNAPSHOTS_DIR}`, true);
    return dir;
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Every snapshot, newest first. Files that do not fit the layout are skipped. */
  list(): SnapshotInfo[] {
    const dir = this.dir;
    const out: SnapshotInfo[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.json')) continue;
      const info = this.read(file.slice(0, -'.json'.length));
      if (info !== undefined) out.push(info);
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  }

  /** One snapshot, or undefined. The id is checked before it becomes part of a path. */
  get(id: string): SnapshotInfo | undefined {
    return this.read(id);
  }

  private read(id: string): SnapshotInfo | undefined {
    if (!SNAPSHOT_ID.test(id)) return undefined;
    const dir = this.dir;
    try {
      const zip = lstatSync(join(dir, `${id}.zip`));
      const sidecar = lstatSync(join(dir, `${id}.json`));
      if (!zip.isFile() || !sidecar.isFile()) return undefined;
      const meta = SidecarSchema.parse(JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')));
      return { id, name: meta.name, createdAt: meta.createdAt, bytes: zip.size, automatic: meta.automatic };
    } catch {
      return undefined;
    }
  }

  /**
   * Saves the backend as it is now under `name`. An automatic one (an agent's batch, ADR-022) does not count against
   * the limit of named snapshots and goes out with the oldest automatic ones.
   */
  create(name: unknown, options: { automatic?: boolean } = {}): Promise<SnapshotInfo> {
    const clean = checkName(name);
    return this.exclusive(() => this.save(clean, options.automatic === true));
  }

  private async save(name: string, automatic: boolean): Promise<SnapshotInfo> {
    const existing = this.list();
    if (!automatic && existing.filter((info) => !info.automatic).length >= MAX_NAMED_SNAPSHOTS) {
      throw new SnapshotError(409, `This backend already has ${String(MAX_NAMED_SNAPSHOTS)} snapshots. Delete one first.`);
    }
    const dir = this.dir;
    const at = this.now();
    const id = `${at.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}-${randomBytes(3).toString('hex')}`;
    const temp = join(dir, `.${id}.zip.tmp`);
    try {
      const engine = this.manager.engine;
      await exportSnapshot({ dir: engine.folder.dir, db: engine.store.db, now: () => at }, temp);
      renameSync(temp, join(dir, `${id}.zip`));
    } catch (error) {
      rmSync(temp, { force: true });
      throw error;
    }
    writeFileSync(join(dir, `${id}.json`), `${JSON.stringify({ name, createdAt: at.toISOString(), automatic })}\n`, { flag: 'wx', mode: 0o600 });
    if (automatic) {
      const automaticOnes = this.list().filter((info) => info.automatic);
      for (const old of automaticOnes.slice(MAX_AUTOMATIC_SNAPSHOTS)) this.removeFiles(old.id);
    }
    const info = this.read(id);
    if (info === undefined) throw new Error('The snapshot was not saved.');
    return info;
  }

  /** Deletes a snapshot. False when there is none with that id. */
  remove(id: string): Promise<boolean> {
    return this.exclusive(() => {
      if (this.read(id) === undefined) return Promise.resolve(false);
      this.removeFiles(id);
      return Promise.resolve(true);
    });
  }

  private removeFiles(id: string): void {
    if (!SNAPSHOT_ID.test(id)) return;
    rmSync(join(this.dir, `${id}.json`), { force: true });
    rmSync(join(this.dir, `${id}.zip`), { force: true });
  }

  /**
   * Brings the backend back to a snapshot. The archive is unpacked and checked in full first (names, sizes, checksums,
   * the database and the definition), then an automatic snapshot is saved. If the definition cannot be applied, the
   * old `handlers/` and `seed/` are put back and nothing else has changed.
   */
  restore(id: string): Promise<SnapshotRestore> {
    return this.exclusive(async () => {
      const restored = this.read(id);
      if (restored === undefined) throw new NotFoundError(`No snapshot "${id}".`);
      const engine = this.manager.engine;
      const root = engine.folder.dir;
      for (const part of ['handlers', 'seed']) {
        if (lstatSync(join(root, part), { throwIfNoEntry: false })?.isSymbolicLink() === true) {
          throw new SnapshotError(409, `${part}/ is a symbolic link, so a restore would not bring it back. Restore this backend by hand.`);
        }
      }
      const work = mkdtempSync(join(this.dir, '.restore-'));
      try {
        const unpacked = join(work, 'backend');
        await importSnapshot(join(this.dir, `${id}.zip`), unpacked);
        const definition = JSON.parse(readDefinitionText(join(unpacked, DEFINITION_FILE)).text) as unknown;
        const before = await this.save(`Before restoring "${restored.name}"`, true);

        const old = join(work, 'old');
        ensureRealDir(old, 'old', true);
        const moved: string[] = [];
        for (const part of ['handlers', 'seed']) {
          if (lstatSync(join(root, part), { throwIfNoEntry: false }) !== undefined) {
            renameSync(join(root, part), join(old, part));
            moved.push(part);
          }
          if (lstatSync(join(unpacked, part), { throwIfNoEntry: false }) !== undefined) renameSync(join(unpacked, part), join(root, part));
        }
        try {
          await this.manager.commit(definition, { confirm: true });
        } catch (error) {
          for (const part of ['handlers', 'seed']) rmSync(join(root, part), { recursive: true, force: true });
          for (const part of moved) renameSync(join(old, part), join(root, part));
          throw error;
        }

        const unpackedData = join(unpacked, DATA_DIR);
        const db = join(unpackedData, DATABASE_FILE);
        if (lstatSync(db, { throwIfNoEntry: false }) !== undefined) replaceData(engine.store.db, db);
        replaceMedia(engine.media.root, join(unpackedData, 'media'));
        return { restored, before };
      } finally {
        rmSync(work, { recursive: true, force: true });
      }
    });
  }

  /** "Reset to seed", after an automatic snapshot. See `Engine.resetToSeed`. */
  resetToSeed(): Promise<SeedReset> {
    return this.exclusive(async () => {
      const before = await this.save('Before reset to seed', true);
      const result = await this.manager.engine.resetToSeed();
      return { before, ...result };
    });
  }
}

function checkName(name: unknown): string {
  if (typeof name !== 'string') throw new SnapshotError(400, 'Send { "name" } as text.');
  const clean = name.trim();
  if (clean === '') throw new SnapshotError(400, 'The name is empty.');
  if (clean.length > MAX_SNAPSHOT_NAME) throw new SnapshotError(400, `The name is longer than ${String(MAX_SNAPSHOT_NAME)} characters.`);
  if ([...clean].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)) throw new SnapshotError(400, 'The name has a control character.');
  return clean;
}

/** A table name read from `sqlite_master`, quoted. */
const quoteTable = (name: string): string => `"${name.replace(/"/g, '""')}"`;

/**
 * Replaces the rows of every table with the snapshot's, in one transaction, over the columns both have (the definition
 * was applied just before, so they match). Tables the snapshot lacks are emptied. `_meta` keeps the applied schema and
 * takes only which seed users were created; logs stay.
 */
function replaceData(db: DatabaseSync, file: string): void {
  db.exec(`ATTACH DATABASE '${file.replace(/'/g, "''")}' AS snap`);
  const tables = (schema: string): string[] => db.prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).all().map((row) => String(row.name));
  const columns = (schema: string, table: string): string[] => db.prepare(`SELECT name FROM pragma_table_info(?, ?)`).all(table, schema).map((row) => String(row.name));
  const hasSequence = (schema: string): boolean => db.prepare(`SELECT 1 AS found FROM ${schema}.sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'`).get() !== undefined;
  try {
    const inSnapshot = new Set(tables('snap'));
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      const copied: string[] = [];
      for (const table of tables('main')) {
        if (KEPT_TABLES.has(table)) continue;
        db.exec(`DELETE FROM main.${quoteTable(table)}`);
        copied.push(table);
        if (!inSnapshot.has(table)) continue;
        const theirs = new Set(columns('snap', table));
        const shared = columns('main', table).filter((column) => theirs.has(column)).map(quoteTable);
        if (shared.length > 0) db.exec(`INSERT INTO main.${quoteTable(table)} (${shared.join(', ')}) SELECT ${shared.join(', ')} FROM snap.${quoteTable(table)}`);
      }
      if (hasSequence('main')) {
        const remove = db.prepare('DELETE FROM main.sqlite_sequence WHERE name = ?');
        for (const table of copied) remove.run(table);
        if (hasSequence('snap')) {
          const add = db.prepare('INSERT INTO main.sqlite_sequence (name, seq) SELECT name, seq FROM snap.sqlite_sequence WHERE name = ?');
          for (const table of copied) add.run(table);
        }
      }
      db.prepare("DELETE FROM main._meta WHERE key = 'seeded_users'").run();
      if (inSnapshot.has('_meta')) db.exec("INSERT INTO main._meta (key, value) SELECT key, value FROM snap._meta WHERE key = 'seeded_users'");
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  } finally {
    db.exec('DETACH DATABASE snap');
  }
}

/** Swaps the uploaded files for the snapshot's (`<root>/<id[0..2]>/<id>`). The upload temp folder stays. */
function replaceMedia(root: string, from: string): void {
  for (const entry of readdirSync(root)) {
    if (entry === '.tmp') continue;
    rmSync(join(root, entry), { recursive: true, force: true });
  }
  if (lstatSync(from, { throwIfNoEntry: false })?.isDirectory() !== true) return;
  for (const entry of readdirSync(from)) {
    if (entry === '.tmp' || !statSync(join(from, entry)).isDirectory()) continue;
    renameSync(join(from, entry), join(root, entry));
  }
}
