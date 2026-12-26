import { useUnreadCountQuery } from '@features/notifications/api/queries';
import { useChangesStore } from '@features/notifications/store/changes.store';

/** How many are unread, without the ones that were just read or removed here. */
export function useUnreadCount(): number {
  const { data } = useUnreadCountQuery();
  const uncounted = useChangesStore(({ uncountedIds }) => uncountedIds.size);
  return Math.max(0, (data?.unread ?? 0) - uncounted);
}
