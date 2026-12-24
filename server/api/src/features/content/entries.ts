import type { Field } from '../../contract/admin/content-types.ts';
import type { Tables } from '../../shared/database.ts';
import { violatedUnique } from '../../shared/database-errors.ts';
import { Problem } from '../../shared/problem.ts';
import { checkRequired, type Values } from './fields.ts';
import { stateOf } from './state.ts';

type Row = NonNullable<Awaited<ReturnType<typeof lockEntry>>>;
type Saved = Readonly<{ values: Values; by: string; at: Date }>;

/** The entry, kept for this transaction: two editors who save at once wait for each other. */
export async function lockEntry(tables: Tables, id: number) {
  const row = await tables.ContentEntry.where({ id }).forNoKeyUpdate().first();
  if (!row) {
    throw new Problem(404, 'Not found');
  }
  return row;
}

/** Nobody may replace or publish a text that they have not seen. */
export function checkVersion({ version }: Row, seen: number): void {
  if (version !== seen) {
    throw new Problem(409, 'Somebody saved a newer version');
  }
}

/** A new entry. The app does not show it before `publish`. */
export async function createEntry(
  tables: Tables,
  { type, slug, values, by, at }: Saved & Readonly<{ type: string; slug: string }>,
) {
  try {
    const row = await tables.ContentEntry.create({
      type,
      slug,
      values: {},
      draft: values,
      updatedAt: at,
      savedAt: at,
    });
    await tables.ContentVersion.create({
      entryId: row.id,
      number: row.version,
      values,
      savedBy: by,
      savedAt: at,
    });
    return row;
  } catch (error) {
    if (violatedUnique(error)) {
      throw new Problem(409, 'The type has an entry with this slug');
    }
    throw error;
  }
}

/** Only the portal shows the new text. What the app shows does not change. */
export async function saveVersion(
  tables: Tables,
  { id, version }: Row,
  { values, by, at }: Saved,
): Promise<number> {
  const number = version + 1;
  await tables.ContentVersion.create({
    entryId: id,
    number,
    values,
    savedBy: by,
    savedAt: at,
  });
  await tables.ContentEntry.where({ id }).updateAll({
    draft: values,
    version: number,
    savedAt: at,
  });
  return number;
}

type Schedule = Readonly<{ publishAt: Date | null; expireAt: Date | null; now: Date }>;

const wrong = (path: string, message: string) =>
  new Problem(400, 'The request is not valid', { errors: [{ path, message }] });

/** Copies the newest text to where the app finds it. */
export async function publish(
  tables: Tables,
  row: Row,
  { fields, values }: Readonly<{ fields: readonly Field[]; values: Values }>,
  { publishAt, expireAt, now }: Schedule,
): Promise<void> {
  checkRequired(fields, values);
  const isLive = stateOf(row, now) === 'live';
  const later = publishAt !== null && publishAt > now ? publishAt : null;
  if (isLive && later) {
    // There is one text for the app. It would be gone until then.
    throw wrong('publishAt', 'People see this entry now, so a change cannot wait');
  }
  if (expireAt !== null && expireAt <= (later ?? now)) {
    throw wrong('expireAt', 'The end is before the start');
  }
  await tables.ContentEntry.where({ id: row.id }).updateAll({
    values,
    publishedVersion: row.version,
    // A correction keeps its place in the list of the app.
    publishedAt: isLive ? row.publishedAt : (later ?? now),
    publishAt: later,
    expireAt,
    updatedAt: now,
  });
}

/** Takes the entry out of the app. The text stays as the draft. */
export async function unpublish(tables: Tables, row: Row): Promise<void> {
  if (row.publishedAt === null) {
    throw new Problem(409, 'It is not published');
  }
  await tables.ContentEntry.where({ id: row.id }).updateAll({
    values: {},
    publishedVersion: null,
    publishedAt: null,
    publishAt: null,
    expireAt: null,
  });
}
