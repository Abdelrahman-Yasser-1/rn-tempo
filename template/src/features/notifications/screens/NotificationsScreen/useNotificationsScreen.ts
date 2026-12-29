import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import {
  useReadAllNotificationsMutation,
  useReadNotificationMutation,
} from '@features/notifications/api/mutations';
import {
  useNotificationsInfiniteQuery,
  useUnreadCountQuery,
} from '@features/notifications/api/queries';
import { MIN_ROWS_LEFT } from '@features/notifications/constants';
import { useRemoveNotification } from '@features/notifications/hooks/useRemoveNotification';
import { useUnreadCount } from '@features/notifications/hooks/useUnreadCount';
import { useChangesStore } from '@features/notifications/store/changes.store';
import type { Notification, NotificationsPage } from '@features/notifications/types';
import { applyChanges } from '@features/notifications/utils/applyChanges';
import { getLinkPath, openLinkPath } from '@features/notifications/utils/notificationLinks';
import { useLanguage } from '@services/i18n/useLanguage';

/** The pages with the changes of the person on top, and what the list needs to load more. */
function useNotificationRows(language: string) {
  const changes = useChangesStore(
    useShallow(({ readIds, readUpTo, hiddenIds }) => ({ readIds, readUpTo, hiddenIds })),
  );
  const query = useNotificationsInfiniteQuery(language);
  const { data, hasNextPage, fetchStatus, isError, fetchNextPage, refetch } = query;
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Stable while nothing changed, so the rows on the screen do not render again.
  const getItems = useCallback(
    (page: NotificationsPage) => applyChanges(page.notifications, changes),
    [changes],
  );
  const rows = useMemo(() => data?.pages.flatMap(getItems) ?? [], [data, getItems]);

  // Removing rows makes the list too short to scroll, and then it would never ask for more.
  const shouldLoadMore =
    rows.length < MIN_ROWS_LEFT && hasNextPage && fetchStatus === 'idle' && !isError;
  useEffect(() => {
    if (shouldLoadMore) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [shouldLoadMore, fetchNextPage]);

  return {
    rows,
    getItems,
    isLoadingMore: hasNextPage && fetchStatus !== 'paused' && !isError,
    listQuery: {
      data,
      error: query.error,
      fetchStatus: query.fetchStatus,
      isPending: query.isPending,
      // Only for a pull: the list also loads again by itself, and that needs no spinner.
      isRefetching: isRefreshing,
      isPlaceholderData: query.isPlaceholderData,
      isFetchingNextPage: query.isFetchingNextPage,
      isFetchNextPageError: query.isFetchNextPageError,
      hasNextPage,
      fetchNextPage,
      refetch: async () => {
        setIsRefreshing(true);
        try {
          return await refetch();
        } finally {
          setIsRefreshing(false);
        }
      },
    },
    loadedAt: query.dataUpdatedAt,
  };
}

/** Logic of the notifications screen: the rows, the number, and what a press or a swipe does. */
export function useNotificationsScreen() {
  const navigation = useNavigation();
  const { language } = useLanguage();
  const { rows, listQuery, ...list } = useNotificationRows(language);
  const { refetch: refetchCount } = useUnreadCountQuery();
  const unread = useUnreadCount();
  const { mutate: read } = useReadNotificationMutation();
  const { mutate: readAll } = useReadAllNotificationsMutation();
  const onRemove = useRemoveNotification();

  const onRowPress = useCallback(
    (notification: Notification) => {
      if (!notification.read) {
        read(notification.id);
      }
      const path = getLinkPath(notification.link);
      if (path !== null) {
        void openLinkPath(path);
      }
    },
    [read],
  );

  const newestId = listQuery.data?.pages[0]?.notifications[0]?.id;

  return {
    ...list,
    language,
    hasRows: rows.length > 0,
    // The number may be missing or older than the rows. It never says less than the screen shows.
    unread: Math.max(unread, rows.filter((row) => !row.read).length),
    listQuery: {
      ...listQuery,
      refetch: () => {
        void refetchCount();
        return listQuery.refetch();
      },
    },
    onRowPress,
    onRemove,
    onReadAll: () => {
      if (newestId !== undefined) {
        readAll(newestId);
      }
    },
    onBack: navigation.goBack,
  };
}
