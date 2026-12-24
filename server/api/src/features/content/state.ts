import type { ContentState } from '../../contract/admin/content.ts';

type Times = Readonly<{
  publishedAt: Date | null;
  publishAt: Date | null;
  expireAt: Date | null;
}>;

/** The same rule as `visible` in `routes.ts`, which says it to the database. */
export function stateOf({ publishedAt, publishAt, expireAt }: Times, now: Date): ContentState {
  if (publishedAt === null) {
    return 'draft';
  }
  if (expireAt !== null && expireAt <= now) {
    return 'ended';
  }
  return publishAt !== null && publishAt > now ? 'scheduled' : 'live';
}
