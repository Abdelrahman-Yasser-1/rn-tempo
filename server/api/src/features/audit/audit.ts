import type { AuditAction } from '../../contract/admin/reports.ts';
import type { Tables } from '../../shared/database.ts';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type Changes = Record<string, { from: Json; to: Json }>;

/** What a write did. `mount.write` saves it together with the change. */
export type Audit = Readonly<{
  action: AuditAction;
  /** `user:12`. Users of the app only by number: whoever reads the log may not know them. */
  target: string;
  changes?: Changes;
}>;

type Actor = Readonly<{ id: number | null; name: string }>;

/**
 * The fields that differ. Name every field that may be written down: a password or a new column then
 * cannot end up in the log.
 */
export function changesOf<T extends object>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): Changes {
  // Own fields only: a flag may be called `constructor`, which every object seems to have.
  // Only JSON can be stored. The cast is safe for what the contracts allow: texts, numbers, booleans.
  const read = (from: T, field: keyof T) =>
    (Object.hasOwn(from, field) ? (from[field] ?? null) : null) as Json;
  return Object.fromEntries(
    fields
      .map((field) => [field, { from: read(before, field), to: read(after, field) }] as const)
      .filter(([, { from, to }]) => JSON.stringify(from) !== JSON.stringify(to)),
  );
}

/** Pass the tables of the transaction that makes the change, so that both are saved or neither. */
export async function writeAudit(
  tables: Tables,
  at: Date,
  actor: Actor,
  { action, target, changes = {} }: Audit,
): Promise<void> {
  await tables.AuditEntry.create({
    at,
    adminId: actor.id,
    adminName: actor.name,
    action,
    target,
    changes,
  });
}
