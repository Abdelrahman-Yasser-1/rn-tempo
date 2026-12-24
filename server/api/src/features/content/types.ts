import { z } from 'zod';

import { FieldSchema, type Field } from '../../contract/admin/content-types.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';

const fieldsSchema = z.array(FieldSchema);

/** The fields of a type, or `undefined` when there is no such type. */
export async function findFields(tables: Tables, name: string): Promise<Field[] | undefined> {
  const row = await tables.ContentType.where({ name }).first();
  return row ? fieldsSchema.parse(row.fields) : undefined;
}

/** Keeps the type for this transaction, so that nobody edits or removes it meanwhile. */
export async function lockFields(tables: Tables, name: string): Promise<Field[]> {
  await tables.ContentType.where({ name }).forNoKeyUpdate().first();
  const fields = await findFields(tables, name);
  if (!fields) {
    throw new Problem(404, 'There is no such content type');
  }
  return fields;
}

export async function allTypes(tables: Tables): Promise<ReadonlyMap<string, Field[]>> {
  const rows = await tables.ContentType.orderBy((row) => row.name.asc()).all();
  return new Map(rows.map(({ name, fields }) => [name, fieldsSchema.parse(fields)]));
}
