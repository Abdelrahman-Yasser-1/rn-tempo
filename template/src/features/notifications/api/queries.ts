import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { notificationKeys } from './keys';
import {
  fetchNotifications,
  fetchNotificationSettings,
  fetchUnreadCount,
} from './notifications.api';

const FIRST_PAGE: number | null = null;

/** Pages of notifications, the newest first. Always fresh: the bell may just have said "1 new". */
export function useNotificationsInfiniteQuery(language: string) {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(language),
    queryFn: ({ pageParam }) => fetchNotifications(pageParam),
    initialPageParam: FIRST_PAGE,
    // An id and not a row number, so a message that arrives or leaves moves no page.
    getNextPageParam: ({ next }) => next,
    staleTime: 0,
  });
}

/** How many are unread. Also asked again each time the app comes back. */
export function useUnreadCountQuery() {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: fetchUnreadCount,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
  });
}

export function useNotificationSettingsQuery() {
  return useQuery({
    queryKey: notificationKeys.settings(),
    queryFn: fetchNotificationSettings,
  });
}
