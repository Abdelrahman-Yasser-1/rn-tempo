import { z } from 'zod';

import { defineEndpoint } from '../shared/endpoint.ts';

export const LOCALES = ['en', 'ar', 'es', 'de', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];
/** Fills the fields that a translation leaves out. */
export const DEFAULT_LOCALE = 'en' satisfies Locale;

const locale = z.enum(LOCALES).default(DEFAULT_LOCALE);
const type = z.string().min(1).max(100);
const PAGE_MAX = 100;

export const ContentEntrySchema = z
  .object({
    id: z.int(),
    slug: z.string(),
    type: z.string(),
    locale: z.enum(LOCALES),
    availableLocales: z.array(z.enum(LOCALES)),
    fallbackFields: z
      .array(z.string())
      .meta({ description: 'Fields without a translation. They hold the English text' }),
    fields: z
      .record(z.string(), z.json())
      .meta({ description: 'The fields of the type. A field without a value is null' }),
    updatedAt: z.iso.datetime(),
    publishedAt: z.iso.datetime(),
  })
  .meta({ id: 'ContentEntry' });

export const listContent = defineEndpoint({
  id: 'content.list',
  method: 'get',
  path: '/content/:type',
  summary: 'Published entries of a type, the newest first',
  tag: 'content',
  access: 'public',
  params: z.object({ type }),
  query: z.object({
    locale,
    limit: z.coerce.number().int().min(1).max(PAGE_MAX).default(20),
    cursor: z.coerce
      .number()
      .int()
      .min(0)
      .max(2 ** 31 - 1)
      .default(0)
      .meta({ description: '`nextCursor` of the previous page' }),
  }),
  status: 200,
  response: z
    .object({ items: z.array(ContentEntrySchema), nextCursor: z.string().nullable() })
    .meta({ id: 'ContentPage' }),
  problems: { 404: 'There is no such type' },
});

export const getContent = defineEndpoint({
  id: 'content.get',
  method: 'get',
  path: '/content/:type/:idOrSlug',
  summary: 'One published entry, by id or slug',
  tag: 'content',
  access: 'public',
  params: z.object({ type, idOrSlug: z.string().min(1).max(200) }),
  query: z.object({ locale }),
  status: 200,
  response: ContentEntrySchema,
  problems: { 404: 'There is no such published entry' },
});
