import { z } from 'zod';

import { FieldSchema, type Field } from '../../contract/admin/content-types.ts';
import type { Tables } from '../../shared/database.ts';

const fieldsSchema = z.array(FieldSchema);

/** The fields of a type, or `undefined` when there is no such type. */
export async function findFields(tables: Tables, name: string): Promise<Field[] | undefined> {
  const row = await tables.ContentType.where({ name }).first();
  return row ? fieldsSchema.parse(row.fields) : undefined;
}

export async function allTypes(tables: Tables): Promise<ReadonlyMap<string, Field[]>> {
  const rows = await tables.ContentType.orderBy((row) => row.name.asc()).all();
  return new Map(rows.map(({ name, fields }) => [name, fieldsSchema.parse(fields)]));
}
