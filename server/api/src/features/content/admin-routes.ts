import { isDeepStrictEqual } from 'node:util';

import type { AppDeps } from '../../app.ts';
import type { Field } from '../../contract/admin/content-types.ts';
import {
  addEntry,
  listEntries,
  listVersions,
  publishEntry,
  readEntry,
  readVersion,
  removeEntry,
  restoreEntry,
  saveEntry,
  unpublishEntry,
} from '../../contract/admin/content.ts';
import { LOCALES } from '../../contract/content.ts';
import { PAGE_SIZE } from '../../contract/admin/shared.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';
import {
  checkVersion,
  createEntry,
  lockEntry,
  publish,
  saveVersion,
  unpublish,
} from './entries.ts';
import { checkValues, keepFitting, own, titleOf, valuesSchema, type Values } from './fields.ts';
import { addImageSizes } from './images.ts';
import { stateOf } from './state.ts';
import { allTypes, findFields, lockFields } from './types.ts';

type EntryRow = Awaited<ReturnType<typeof lockEntry>>;

const target = ({ type, slug }: Pick<EntryRow, 'type' | 'slug'>) => `content:${type}/${slug}`;
const iso = (date: Date | null) => date?.toISOString() ?? null;
/** Which texts differ, such as `en.title, ar.body`. The versions have the texts themselves. */
function changedFields(fields: readonly Field[], from: Values, to: Values): string {
  const changed = LOCALES.flatMap((locale) =>
    fields
      .filter(({ name }) => !isDeepStrictEqual(own(from[locale], name), own(to[locale], name)))
      .map(({ name }) => `${locale}.${name}`),
  );
  return changed.join(', ');
}

const date = (text: string | null) => (text === null ? null : new Date(text));

export function contentAdminRoutes(
  mount: AdminMount,
  { db, clock }: Pick<AppDeps, 'db' | 'clock'>,
) {
  const summary = (row: EntryRow, fields: readonly Field[]) => ({
    id: row.id,
    type: row.type,
    slug: row.slug,
    title: titleOf(fields, valuesSchema.parse(row.draft), row.slug),
    state: stateOf(row, clock()),
    hasChanges: row.publishedVersion !== null && row.publishedVersion !== row.version,
    version: row.version,
    savedAt: row.savedAt.toISOString(),
  });

  async function fieldsOf(tables: Tables, type: string): Promise<Field[]> {
    const fields = await findFields(tables, type);
    if (!fields) {
      throw new Problem(404, 'There is no such content type');
    }
    return fields;
  }

  async function find(tables: Tables, id: number): Promise<EntryRow> {
    const row = await tables.ContentEntry.where({ id }).first();
    if (!row) {
      throw new Problem(404, 'Not found');
    }
    return row;
  }

  async function view(tables: Tables, id: number) {
    const row = await find(tables, id);
    const fields = await fieldsOf(tables, row.type);
    return {
      ...summary(row, fields),
      values: keepFitting(fields, valuesSchema.parse(row.draft)),
      publishedVersion: row.publishedVersion,
      publishAt: iso(row.publishAt),
      expireAt: iso(row.expireAt),
    };
  }

  const check = async (tables: Tables, fields: readonly Field[], values: Values) =>
    addImageSizes(tables, fields, checkValues(fields, values));

  mount.read(listEntries, async ({ query: { type, page } }) => {
    const all = db.orm.public.ContentEntry;
    const found = type === undefined ? all : all.where({ type });
    const { total } = await found.aggregate((rows) => ({ total: rows.count() }));
    const rows = await found
      .orderBy([(row) => row.savedAt.desc(), (row) => row.id.desc()])
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all();
    const types = await allTypes(db.orm.public);
    const items = rows.map((row) => summary(row, types.get(row.type) ?? []));
    return { total, pageSize: PAGE_SIZE, items };
  });

  mount.read(readEntry, ({ params: { id } }) => view(db.orm.public, id));

  async function findVersion(tables: Tables, entryId: number, number: number) {
    const version = await tables.ContentVersion.where({ entryId, number }).first();
    if (!version) {
      throw new Problem(404, 'There is no such version');
    }
    return version;
  }

  mount.read(readVersion, async ({ params: { id, number } }) => {
    const row = await find(db.orm.public, id);
    const { savedBy, savedAt, values } = await findVersion(db.orm.public, id, number);
    return {
      number,
      savedBy,
      savedAt: savedAt.toISOString(),
      published: number === row.publishedVersion,
      values: keepFitting(await fieldsOf(db.orm.public, row.type), valuesSchema.parse(values)),
    };
  });

  mount.read(listVersions, async ({ params: { id }, query: { page } }) => {
    const row = await find(db.orm.public, id);
    const fields = await fieldsOf(db.orm.public, row.type);
    const found = db.orm.public.ContentVersion.where({ entryId: id });
    const { total } = await found.aggregate((rows) => ({ total: rows.count() }));
    const versions = await found
      .orderBy((version) => version.number.desc())
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all();
    const items = versions.map(({ number, savedBy, savedAt, values }) => ({
      number,
      savedBy,
      savedAt: savedAt.toISOString(),
      title: titleOf(fields, valuesSchema.parse(values), row.slug),
      published: number === row.publishedVersion,
    }));
    return { total, pageSize: PAGE_SIZE, items };
  });

  mount.write(addEntry, async ({ admin, body: { type, slug, values } }, tables) => {
    const fields = await lockFields(tables, type);
    const checked = await check(tables, fields, values);
    const row = await createEntry(tables, {
      type,
      slug,
      values: checked,
      by: admin.name,
      at: clock(),
    });
    return {
      reply: await view(tables, row.id),
      audit: { action: 'content.add', target: target(row) },
    };
  });

  mount.write(saveEntry, async ({ admin, params: { id }, body }, tables) => {
    const row = await lockEntry(tables, id);
    checkVersion(row, body.version);
    const fields = await fieldsOf(tables, row.type);
    const values = await check(tables, fields, body.values);
    const changed = changedFields(fields, valuesSchema.parse(row.draft), values);
    const version = await saveVersion(tables, row, { values, by: admin.name, at: clock() });
    return {
      reply: await view(tables, id),
      audit: {
        action: 'content.save',
        target: target(row),
        changes: {
          version: { from: row.version, to: version },
          fields: { from: null, to: changed },
        },
      },
    };
  });

  mount.write(publishEntry, async ({ params: { id }, body }, tables) => {
    const row = await lockEntry(tables, id);
    checkVersion(row, body.version);
    const fields = await fieldsOf(tables, row.type);
    const values = keepFitting(fields, valuesSchema.parse(row.draft));
    await publish(
      tables,
      row,
      { fields, values },
      { publishAt: date(body.publishAt), expireAt: date(body.expireAt), now: clock() },
    );
    const reply = await view(tables, id);
    return {
      reply,
      audit: {
        action: 'content.publish',
        target: target(row),
        changes: {
          version: { from: row.publishedVersion, to: row.version },
          publishAt: { from: iso(row.publishAt), to: reply.publishAt },
          expireAt: { from: iso(row.expireAt), to: reply.expireAt },
        },
      },
    };
  });

  mount.write(unpublishEntry, async ({ params: { id } }, tables) => {
    const row = await lockEntry(tables, id);
    await unpublish(tables, row);
    return {
      reply: await view(tables, id),
      audit: {
        action: 'content.unpublish',
        target: target(row),
        changes: { version: { from: row.publishedVersion, to: null } },
      },
    };
  });

  mount.write(restoreEntry, async ({ admin, params: { id }, body }, tables) => {
    const row = await lockEntry(tables, id);
    checkVersion(row, body.version);
    const old = await findVersion(tables, id, body.number);
    const fields = await fieldsOf(tables, row.type);
    const values = keepFitting(fields, valuesSchema.parse(old.values));
    await saveVersion(tables, row, { values, by: admin.name, at: clock() });
    return {
      reply: await view(tables, id),
      audit: {
        action: 'content.restore',
        target: target(row),
        changes: { version: { from: row.version, to: body.number } },
      },
    };
  });

  mount.write(removeEntry, async ({ params: { id } }, tables) => {
    const row = await lockEntry(tables, id);
    if (row.publishedAt !== null) {
      throw new Problem(409, 'It is published');
    }
    await tables.ContentEntry.where({ id }).deleteAll();
    return { reply: { id }, audit: { action: 'content.remove', target: target(row) } };
  });
}
