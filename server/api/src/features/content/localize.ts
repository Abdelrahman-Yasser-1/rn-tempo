import { z } from 'zod';

import {
  DEFAULT_LOCALE,
  LOCALES,
  type ContentEntrySchema,
  type Locale,
} from '../../contract/content.ts';

/** The fields of each type. The app validates them with its own schema. */
const FIELDS = {
  announcement: ['title', 'body', 'image', 'ctaLabel', 'ctaUrl'],
} as const;

export function isContentType(type: string): type is keyof typeof FIELDS {
  return Object.hasOwn(FIELDS, type);
}

const valuesSchema = z.partialRecord(z.enum(LOCALES), z.record(z.string(), z.json()));

type Row = Readonly<{
  id: number;
  type: string;
  slug: string;
  values: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}>;

/** One entry in one language. What is not translated comes from English and is listed. */
export function localize(row: Row, locale: Locale): z.input<typeof ContentEntrySchema> {
  const values = valuesSchema.parse(row.values);
  const fieldNames = isContentType(row.type) ? FIELDS[row.type] : [];
  const fallbackFields: string[] = [];
  const fields: z.input<typeof ContentEntrySchema>['fields'] = {};
  for (const name of fieldNames) {
    const own = values[locale]?.[name] ?? null;
    const fallback = values[DEFAULT_LOCALE]?.[name] ?? null;
    if (own === null && fallback !== null) {
      fallbackFields.push(name);
    }
    fields[name] = own ?? fallback;
  }
  return {
    id: row.id,
    type: row.type,
    slug: row.slug,
    locale,
    availableLocales: LOCALES.filter((name) => values[name] !== undefined),
    fallbackFields,
    fields,
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: (row.publishedAt ?? row.updatedAt).toISOString(),
  };
}
