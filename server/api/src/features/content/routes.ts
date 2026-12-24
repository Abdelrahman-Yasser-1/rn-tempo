import type { Request } from 'express';

import { getContent, listContent } from '../../contract/content.ts';
import type { Mount } from '../../shared/mount.ts';
import { Problem } from '../../shared/problem.ts';
import { localize } from './localize.ts';
import type { ContentSource } from './source.ts';

/** The app requires a complete address, and an emulator reaches the API under another one. */
const mediaUrlFor =
  ({ protocol, host, baseUrl }: Request) =>
  (name: string) =>
    // Strapi can keep its pictures somewhere public. It then names the complete address.
    name.startsWith('https://') ? name : `${protocol}://${host}${baseUrl}/media/${name}`;

export function contentRoutes(mount: Mount, source: ContentSource): void {
  async function fieldsOf(type: string) {
    const fields = await source.fieldsOf(type);
    if (!fields) {
      throw new Problem(404, 'There is no such content type');
    }
    return fields;
  }

  mount(listContent, async ({ params: { type }, query: { locale, limit, cursor }, request }) => {
    const options = { fields: await fieldsOf(type), locale, mediaUrl: mediaUrlFor(request) };
    const { rows, hasMore } = await source.list(type, { offset: cursor, limit });
    return {
      items: rows.map((row) => localize(row, options)),
      nextCursor: hasMore ? String(cursor + limit) : null,
    };
  });

  mount(getContent, async ({ params: { type, idOrSlug }, query, request }) => {
    const fields = await fieldsOf(type);
    const row = await source.find(type, idOrSlug);
    if (!row) {
      throw new Problem(404, 'There is no such published entry');
    }
    return localize(row, { fields, locale: query.locale, mediaUrl: mediaUrlFor(request) });
  });
}
