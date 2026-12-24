import { z } from 'zod';

import { DEFAULT_LOCALE, LOCALES, type Locale } from '../../../contract/content.ts';
import { isEmpty, type ReadField, type Values } from '../fields.ts';
import type { Row } from '../localize.ts';
import { asId, type ContentSource } from '../source.ts';
import type { StrapiClient } from './client.ts';
import { STRAPI_TYPES } from './types.ts';

const translationSchema = z
  .object({ locale: z.enum(LOCALES), updatedAt: z.iso.datetime() })
  .catchall(z.json());
const entrySchema = translationSchema.extend({
  id: z.int(),
  slug: z.string(),
  publishedAt: z.iso.datetime(),
  // Strapi may have languages that the app does not know. They are left out one by one.
  localizations: z.array(z.unknown()),
});
const pageSchema = z.object({
  data: z.array(entrySchema),
  meta: z.object({ pagination: z.object({ total: z.int() }) }),
});
type Translation = z.infer<typeof translationSchema>;

const uploadSchema = z.object({
  url: z.string(),
  alternativeText: z.string().nullish(),
  width: z.int().positive().nullish(),
  height: z.int().positive().nullish(),
});
const UPLOADS = '/uploads/';

/** Strapi's picture in the form in which the portal's content keeps its own. */
function toImage(value: unknown) {
  const { success, data } = uploadSchema.safeParse(value);
  if (!success) {
    return null;
  }
  const { url, alternativeText, width, height } = data;
  return {
    media: url.startsWith(UPLOADS) ? url.slice(UPLOADS.length) : url,
    alt: alternativeText ?? '',
    ...(width && height ? { width, height } : {}),
  };
}

function toValues(fields: readonly ReadField[], translations: readonly Translation[]): Values {
  const values: Partial<Record<Locale, NonNullable<Values[Locale]>>> = {};
  for (const translation of translations) {
    const written = fields
      .map(({ name, kind }) => {
        const value = translation[name] ?? null;
        return [name, kind === 'image' ? toImage(value) : value] as const;
      })
      .filter(([, value]) => !isEmpty(value));
    if (written.length > 0) {
      values[translation.locale] = Object.fromEntries(written);
    }
  }
  return values;
}

/** One entry with the languages that are published, whatever Strapi calls its parts. */
function toRow(
  type: string,
  fields: readonly ReadField[],
  entry: z.infer<typeof entrySchema>,
): Row {
  const others = entry.localizations.flatMap(
    (localization) => translationSchema.safeParse(localization).data ?? [],
  );
  const changes = [entry, ...others].map(({ updatedAt }) => new Date(updatedAt).getTime());
  return {
    id: entry.id,
    type,
    slug: entry.slug,
    values: toValues(fields, [entry, ...others]),
    publishedAt: new Date(entry.publishedAt),
    updatedAt: new Date(Math.max(...changes)),
  };
}

/**
 * What the team writes in Strapi. Asks for the English entries together with their translations: like in the
 * portal, English is the base, and an entry without it is not shown.
 */
export function strapiSource(client: StrapiClient): ContentSource {
  // Not `STRAPI_TYPES[type]`: that also finds what every object has, such as `constructor`.
  const typeOf = (type: string) =>
    Object.hasOwn(STRAPI_TYPES, type) ? STRAPI_TYPES[type] : undefined;

  async function read(type: string, query: Readonly<Record<string, string>>) {
    const known = typeOf(type);
    if (!known) {
      return { rows: [], total: 0 };
    }
    const images = known.fields.filter(({ kind }) => kind === 'image').map(({ name }) => name);
    const populate = images.length
      ? images.flatMap((name) => [
          [`populate[${name}]`, 'true'],
          [`populate[localizations][populate][${name}]`, 'true'],
        ])
      : [['populate[localizations]', 'true']];
    const reply = await client.read(known.path, {
      // Always said, because this token could read drafts as well.
      status: 'published',
      locale: DEFAULT_LOCALE,
      ...(Object.fromEntries(populate) as Record<string, string>),
      'sort[0]': 'publishedAt:desc',
      'sort[1]': 'id:desc',
      ...query,
    });
    const { data, meta } = pageSchema.parse(reply);
    return {
      rows: data.map((entry) => toRow(type, known.fields, entry)),
      total: meta.pagination.total,
    };
  }

  return {
    fieldsOf: (type) => Promise.resolve(typeOf(type)?.fields),
    async list(type, { offset, limit }) {
      const { rows, total } = await read(type, {
        'pagination[start]': String(offset),
        'pagination[limit]': String(limit),
      });
      return { rows, hasMore: offset + limit < total };
    },
    async find(type, idOrSlug) {
      const id = asId(idOrSlug);
      const { rows } = await read(type, {
        'filters[$or][0][slug][$eq]': idOrSlug,
        ...(id === undefined ? {} : { 'filters[$or][1][id][$eq]': String(id) }),
        'pagination[start]': '0',
        'pagination[limit]': '1',
      });
      return rows[0] ?? null;
    },
  };
}
