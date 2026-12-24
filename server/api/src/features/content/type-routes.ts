import type { AppDeps } from '../../app.ts';
import {
  addContentType,
  listContentTypes,
  removeContentType,
  updateContentType,
  type Field,
} from '../../contract/admin/content-types.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import type { Tables } from '../../shared/database.ts';
import { violatedUnique } from '../../shared/database-errors.ts';
import { Problem, type FieldError } from '../../shared/problem.ts';
import { allTypes, findFields } from './types.ts';

type NewField = Omit<Field, 'locked'>;

/**
 * The fields after an edit. The app reads the locked ones, so they stay as they are, except for the
 * label. The others keep their kind: the values that exist would no longer fit.
 */
function merge(old: readonly Field[], given: readonly NewField[]): Field[] {
  const before = new Map(old.map((field) => [field.name, field]));
  const errors: FieldError[] = [];
  const fields = given.map((field, index) => {
    const known = before.get(field.name);
    if (known && known.kind !== field.kind) {
      errors.push({ path: `fields.${index}.kind`, message: 'A field keeps its kind' });
    }
    return known?.locked ? { ...known, label: field.label } : { ...field, locked: false };
  });
  const missing = old.filter(
    ({ name, locked }) => locked && !given.some((field) => field.name === name),
  );
  errors.push(
    ...missing.map(({ name }) => ({ path: 'fields', message: `The app reads the field ${name}` })),
  );
  if (errors.length > 0) {
    throw new Problem(400, 'The request is not valid', { errors });
  }
  return fields;
}

const names = (fields: readonly NewField[]) => fields.map(({ name }) => name).join(', ');

export function contentTypeRoutes(mount: AdminMount, { db }: Pick<AppDeps, 'db'>): void {
  async function view(tables: Tables, name: string, fields: readonly Field[]) {
    const { entries } = await tables.ContentEntry.where({ type: name }).aggregate((rows) => ({
      entries: rows.count(),
    }));
    return { name, fields: [...fields], entries };
  }

  async function find(tables: Tables, name: string): Promise<Field[]> {
    // Two admins who edit at once wait for each other.
    await tables.ContentType.where({ name }).forNoKeyUpdate().first();
    const fields = await findFields(tables, name);
    if (!fields) {
      throw new Problem(404, 'There is no such content type');
    }
    return fields;
  }

  mount.read(listContentTypes, async () => {
    const types = await allTypes(db.orm.public);
    const items = [];
    for (const [name, fields] of types) {
      items.push(await view(db.orm.public, name, fields));
    }
    return { items };
  });

  mount.write(addContentType, async ({ body: { name, fields: given } }, tables) => {
    const fields = merge([], given);
    try {
      await tables.ContentType.create({ name, fields });
    } catch (error) {
      if (violatedUnique(error)) {
        throw new Problem(409, 'There is a type with this name');
      }
      throw error;
    }
    return {
      reply: await view(tables, name, fields),
      audit: {
        action: 'content-type.add',
        target: `content-type:${name}`,
        changes: { fields: { from: null, to: names(fields) } },
      },
    };
  });

  mount.write(updateContentType, async ({ params: { name }, body }, tables) => {
    const old = await find(tables, name);
    const fields = merge(old, body.fields);
    await tables.ContentType.where({ name }).updateAll({ fields });
    return {
      reply: await view(tables, name, fields),
      audit: {
        action: 'content-type.update',
        target: `content-type:${name}`,
        changes: { fields: { from: names(old), to: names(fields) } },
      },
    };
  });

  mount.write(removeContentType, async ({ params: { name } }, tables) => {
    const { fields, entries } = await view(tables, name, await find(tables, name));
    if (entries > 0 || fields.some(({ locked }) => locked)) {
      throw new Problem(409, entries > 0 ? 'It has entries' : 'The app reads this type');
    }
    await tables.ContentType.where({ name }).deleteAll();
    return {
      reply: { name },
      audit: { action: 'content-type.remove', target: `content-type:${name}` },
    };
  });
}
