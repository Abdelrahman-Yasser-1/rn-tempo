import { or } from '@prisma/orm-postgres/orm-client';

import type { ContentState } from '../../contract/admin/content.ts';
import type { Tables } from '../../shared/database.ts';

type Times = Readonly<{
  publishedAt: Date | null;
  publishAt: Date | null;
  expireAt: Date | null;
}>;

/** What the app may show now: published, already due and not over. `stateOf` calls it `live`. */
export const liveEntries = (tables: Tables, now: Date) =>
  tables.ContentEntry.where((entry) => entry.publishedAt.isNotNull())
    .where((entry) => or(entry.publishAt.isNull(), entry.publishAt.lte(now)))
    .where((entry) => or(entry.expireAt.isNull(), entry.expireAt.gt(now)));

/** The same rule for one row. */
export function stateOf({ publishedAt, publishAt, expireAt }: Times, now: Date): ContentState {
  if (publishedAt === null) {
    return 'draft';
  }
  if (expireAt !== null && expireAt <= now) {
    return 'ended';
  }
  return publishAt !== null && publishAt > now ? 'scheduled' : 'live';
}
