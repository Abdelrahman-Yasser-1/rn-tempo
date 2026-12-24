import type { ReadField } from '../fields.ts';

type StrapiType = Readonly<{
  /** The plural name of the type in Strapi, which is its address there. */
  path: string;
  fields: readonly ReadField[];
}>;

/**
 * The types that the app can read from Strapi. After adding one in `strapi/src/api`, list it here with the
 * fields that the app may see. Nothing else in Strapi is reachable through the API.
 */
export const STRAPI_TYPES: Readonly<Record<string, StrapiType>> = {
  announcement: {
    path: 'announcements',
    fields: [
      { name: 'title', kind: 'text' },
      { name: 'body', kind: 'markdown' },
      { name: 'image', kind: 'image' },
      { name: 'ctaLabel', kind: 'text' },
      { name: 'ctaUrl', kind: 'link' },
    ],
  },
  'help-article': {
    path: 'help-articles',
    fields: [
      { name: 'title', kind: 'text' },
      { name: 'body', kind: 'markdown' },
    ],
  },
};
