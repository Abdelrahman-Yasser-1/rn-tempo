import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useChangesStore } from '@features/notifications/store/changes.store';
import type { NotificationSettings, UnreadCount } from '@features/notifications/types';
import { getErrorMessageKey, normalizeError } from '@services/http/errors';
import { toast } from '@services/toast/toast';

import { notificationKeys } from './keys';
import {
  readAllNotifications,
  readNotification,
  removeNotification,
  saveNotificationSettings,
} from './notifications.api';

const changes = () => useChangesStore.getState();

/** Changes the cached number. Without one (nobody is signed in any more) it stays empty. */
function setUnread(queryClient: QueryClient, update: (unread: number) => number): void {
  queryClient.setQueryData<UnreadCount>(notificationKeys.unreadCount(), (count) =>
    count === undefined ? undefined : { unread: Math.max(0, update(count.unread)) },
  );
}

/** Takes a row out of the cached number, once. Returns whether it was still in there. */
async function takeFromUnread(queryClient: QueryClient, id: number): Promise<boolean> {
  // An answer that is on its way could still count the row.
  await queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount() });
  const wasCounted = changes().uncountedIds.has(id);
  if (wasCounted) {
    setUnread(queryClient, (unread) => unread - 1);
    changes().setCounted(id);
  }
  return wasCounted;
}

/** Asks for the true number after the last change that is running. */
function refreshUnread(queryClient: QueryClient): Promise<void> | undefined {
  return queryClient.isMutating({ mutationKey: notificationKeys.all }) === 1
    ? queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount() })
    : undefined;
}

const isGone = (error: unknown) => normalizeError(error).status === 404;

function useErrorToast() {
  const { t } = useTranslation('errors');
  return (error: unknown) => {
    toast.show({ type: 'error', title: t(getErrorMessageKey(error)) });
  };
}

/** Marks one as read. A refusal says nothing: the person wanted to open it, and it is unread again. */
export function useReadNotificationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: notificationKeys.all,
    mutationFn: readNotification,
    onMutate: (id) => {
      changes().markRead(id);
      return takeFromUnread(queryClient, id);
    },
    onError: (error, id, wasCounted) => {
      if (!changes().readIds.has(id)) {
        // Somebody signed out in the meantime.
        return;
      }
      if (isGone(error)) {
        // The team took it back.
        changes().hide(id);
      } else {
        changes().markUnread(id);
        setUnread(queryClient, (unread) => (wasCounted === true ? unread + 1 : unread));
      }
    },
    onSettled: () => refreshUnread(queryClient),
  });
}

/** Marks everything as read. The variable is the newest id on the screen. */
export function useReadAllNotificationsMutation() {
  const queryClient = useQueryClient();
  const showError = useErrorToast();

  return useMutation({
    mutationKey: notificationKeys.all,
    mutationFn: readAllNotifications,
    onMutate: async (newestId: number) => {
      const { readUpTo } = changes();
      changes().setReadUpTo(newestId);
      await queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount() });
      const count = queryClient.getQueryData<UnreadCount>(notificationKeys.unreadCount());
      setUnread(queryClient, () => 0);
      return { readUpTo, unread: count?.unread };
    },
    onError: (error, newestId, context) => {
      if (changes().readUpTo === newestId) {
        changes().setReadUpTo(context?.readUpTo ?? 0);
        // Without a connection it cannot be asked again.
        setUnread(queryClient, (unread) => context?.unread ?? unread);
        showError(error);
      }
    },
    onSettled: () => refreshUnread(queryClient),
  });
}

/** Removes one that is hidden already. What the server does not have any more is gone as wanted. */
export function useRemoveNotificationMutation() {
  const queryClient = useQueryClient();
  const showError = useErrorToast();

  return useMutation({
    mutationKey: notificationKeys.all,
    mutationFn: async (id: number) => {
      try {
        await removeNotification(id);
      } catch (error) {
        if (!isGone(error)) {
          throw error;
        }
      }
    },
    onMutate: (id) => takeFromUnread(queryClient, id),
    onError: (error, id, wasCounted) => {
      if (changes().hiddenIds.has(id)) {
        changes().restore(id);
        setUnread(queryClient, (unread) => (wasCounted === true ? unread + 1 : unread));
        showError(error);
      }
    },
    onSettled: () => refreshUnread(queryClient),
  });
}

/** Saves the switch for news. The list and the number follow, because news is in neither while it is off. */
export function useSaveNotificationSettingsMutation() {
  const queryClient = useQueryClient();
  const showError = useErrorToast();
  const queryKey = notificationKeys.settings();

  return useMutation({
    mutationKey: notificationKeys.settings(),
    // One after the other, so the last choice wins.
    scope: { id: 'notification-settings' },
    mutationFn: saveNotificationSettings,
    onMutate: async (settings) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<NotificationSettings>(queryKey);
      queryClient.setQueryData<NotificationSettings>(queryKey, settings);
      return { previous };
    },
    onError: (error, _settings, context) => {
      queryClient.setQueryData<NotificationSettings>(queryKey, (current) =>
        current === undefined ? undefined : context?.previous,
      );
      showError(error);
    },
    onSettled: () =>
      queryClient.isMutating({ mutationKey: queryKey }) === 1
        ? queryClient.invalidateQueries({ queryKey: notificationKeys.all })
        : undefined,
  });
}
