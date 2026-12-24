import type { z } from 'zod';

import {
  DEFAULT_LOCALE,
  LOCALES,
  type ContentEntrySchema,
  type Locale,
} from '../../contract/content.ts';
import { imageValue, readValue, valuesSchema, type ReadField } from './fields.ts';

/** An entry as `localize` needs it, wherever it comes from. */
export type Row = Readonly<{
  id: number;
  type: string;
  slug: string;
  values: unknown;
  publishedAt: Date | null;
  updatedAt: Date;
}>;

type Options = Readonly<{
  fields: readonly ReadField[];
  locale: Locale;
  /** The address of an image, for the one who asks. */
  mediaUrl: (name: string) => string;
}>;

/** One entry in one language. What is not translated comes from English and is listed. */
export function localize(
  row: Row,
  { fields, locale, mediaUrl }: Options,
): z.input<typeof ContentEntrySchema> {
  const values = valuesSchema.parse(row.values);
  const fallbackFields: string[] = [];
  const texts: z.input<typeof ContentEntrySchema>['fields'] = {};
  for (const field of fields) {
    const own = readValue(field, values[locale]);
    const fallback = readValue(field, values[DEFAULT_LOCALE]);
    if (own === null && fallback !== null) {
      fallbackFields.push(field.name);
    }
    const value = own ?? fallback;
    if (field.kind === 'image' && value !== null) {
      const { media, alt, width, height } = imageValue.parse(value);
      texts[field.name] = {
        url: mediaUrl(media),
        ...(alt ? { alt } : {}),
        ...(width && height ? { width, height } : {}),
      };
    } else {
      texts[field.name] = value;
    }
  }
  return {
    id: row.id,
    type: row.type,
    slug: row.slug,
    locale,
    availableLocales: LOCALES.filter((name) => values[name] !== undefined),
    fallbackFields,
    fields: texts,
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: (row.publishedAt ?? row.updatedAt).toISOString(),
  };
}
