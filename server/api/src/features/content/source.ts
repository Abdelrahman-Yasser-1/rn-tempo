import { or } from '@prisma/orm-postgres/orm-client';

import type { AppDeps } from '../../app.ts';
import type { ReadField } from './fields.ts';
import type { Row } from './localize.ts';
import { liveEntries } from './state.ts';
import { findFields } from './types.ts';

/** Where the app's content comes from. It returns only what the app may show, in every language. */
export type ContentSource = Readonly<{
  /** The fields of a type, or `undefined` when there is no such type. */
  fieldsOf: (type: string) => Promise<readonly ReadField[] | undefined>;
  /** The newest first. */
  list: (
    type: string,
    page: Readonly<{ offset: number; limit: number }>,
  ) => Promise<{ rows: readonly Row[]; hasMore: boolean }>;
  find: (type: string, idOrSlug: string) => Promise<Row | null>;
}>;

/** An address part that can be an id. */
export const asId = (idOrSlug: string): number | undefined =>
  /^\d{1,9}$/.test(idOrSlug) ? Number(idOrSlug) : undefined;

/** What the team writes in the portal. */
export function databaseSource({ db, clock }: Pick<AppDeps, 'db' | 'clock'>): ContentSource {
  const visible = (type: string) => liveEntries(db.orm.public, clock()).where({ type });
  return {
    fieldsOf: (type) => findFields(db.orm.public, type),
    async list(type, { offset, limit }) {
      // One more than asked, to know whether there is a next page.
      const rows = await visible(type)
        .orderBy([(entry) => entry.publishedAt.desc(), (entry) => entry.id.desc()])
        .offset(offset)
        .limit(limit + 1)
        .all();
      return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
    },
    async find(type, idOrSlug) {
      const id = asId(idOrSlug);
      return visible(type)
        .where((entry) =>
          id === undefined ? entry.slug.eq(idOrSlug) : or(entry.id.eq(id), entry.slug.eq(idOrSlug)),
        )
        .first();
    },
  };
}
