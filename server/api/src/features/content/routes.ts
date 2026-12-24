import { or } from '@prisma/orm-postgres/orm-client';

import type { Request } from 'express';

import type { AppDeps } from '../../app.ts';
import { getContent, listContent } from '../../contract/content.ts';
import type { Mount } from '../../shared/mount.ts';
import { Problem } from '../../shared/problem.ts';
import { localize } from './localize.ts';
import { liveEntries } from './state.ts';
import { findFields } from './types.ts';

/** The app requires a complete address, and an emulator reaches the API under another one. */
const mediaUrlFor =
  ({ protocol, host, baseUrl }: Request) =>
  (name: string) =>
    `${protocol}://${host}${baseUrl}/media/${name}`;

export function contentRoutes(mount: Mount, { db, clock }: Pick<AppDeps, 'db' | 'clock'>): void {
  const visible = (type: string) => liveEntries(db.orm.public, clock()).where({ type });

  async function fieldsOf(type: string) {
    const fields = await findFields(db.orm.public, type);
    if (!fields) {
      throw new Problem(404, 'There is no such content type');
    }
    return fields;
  }

  mount(listContent, async ({ params, query: { locale, limit, cursor }, request }) => {
    const options = { fields: await fieldsOf(params.type), locale, mediaUrl: mediaUrlFor(request) };
    // One more than asked, to know whether there is a next page.
    const rows = await visible(params.type)
      .orderBy([(entry) => entry.publishedAt.desc(), (entry) => entry.id.desc()])
      .offset(cursor)
      .limit(limit + 1)
      .all();
    return {
      items: rows.slice(0, limit).map((row) => localize(row, options)),
      nextCursor: rows.length > limit ? String(cursor + limit) : null,
    };
  });

  mount(getContent, async ({ params: { type, idOrSlug }, query, request }) => {
    const fields = await fieldsOf(type);
    const id = /^\d{1,9}$/.test(idOrSlug) ? Number(idOrSlug) : undefined;
    const row = await visible(type)
      .where((entry) =>
        id === undefined ? entry.slug.eq(idOrSlug) : or(entry.id.eq(id), entry.slug.eq(idOrSlug)),
      )
      .first();
    if (!row) {
      throw new Problem(404, 'There is no such published entry');
    }
    return localize(row, { fields, locale: query.locale, mediaUrl: mediaUrlFor(request) });
  });
}
