import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@features/auth';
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

const session = () => useAuthStore.getState().sessionVersion;
const changes = () => useChangesStore.getState();

/** Changes the cached number. Without one (nobody is signed in any more) it stays empty. */
function setUnread(queryClient: QueryClient, update: (unread: number) => number): void {
  queryClient.setQueryData<UnreadCount>(notificationKeys.unreadCount(), (count) =>
    count === undefined ? undefined : { unread: Math.max(0, update(count.unread)) },
  );
}

/** Takes a row out of the cached number, once. Returns whether it was still in there. */
async function takeFromUnread(queryClient: QueryClient, id: number) {
  const version = session();
  // An answer that is on its way could still count the row.
  await queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount() });
  if (version !== session()) {
    throw new Error('Notification session ended');
  }
  const wasCounted = changes().uncountedIds.has(id);
  if (wasCounted) {
    setUnread(queryClient, (unread) => unread - 1);
    changes().setCounted(id);
  }
  return { version, wasCounted };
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
    onError: (error, id, context) => {
      if (context?.version !== session()) {
        return;
      }
      if (!changes().readIds.has(id)) {
        // Somebody signed out in the meantime.
        return;
      }
      if (isGone(error)) {
        // The team took it back.
        changes().hide(id);
      } else {
        changes().markUnread(id);
        setUnread(queryClient, (unread) => (context.wasCounted ? unread + 1 : unread));
      }
    },
    onSettled: (_data, _error, _vars, context) =>
      context?.version === session() ? refreshUnread(queryClient) : undefined,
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
      const version = session();
      const { readUpTo } = changes();
      changes().setReadUpTo(newestId);
      await queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount() });
      if (version !== session()) {
        throw new Error('Notification session ended');
      }
      const count = queryClient.getQueryData<UnreadCount>(notificationKeys.unreadCount());
      setUnread(queryClient, () => 0);
      return { version, readUpTo, unread: count?.unread };
    },
    onError: (error, newestId, context) => {
      if (context?.version === session() && changes().readUpTo === newestId) {
        changes().setReadUpTo(context.readUpTo);
        // Without a connection it cannot be asked again.
        setUnread(queryClient, (unread) => context.unread ?? unread);
        showError(error);
      }
    },
    onSettled: (_data, _error, _vars, context) =>
      context?.version === session() ? refreshUnread(queryClient) : undefined,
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
    onError: (error, id, context) => {
      if (context?.version !== session()) {
        return;
      }
      if (changes().hiddenIds.has(id)) {
        changes().restore(id);
        setUnread(queryClient, (unread) => (context.wasCounted ? unread + 1 : unread));
        showError(error);
      }
    },
    onSettled: (_data, _error, _vars, context) =>
      context?.version === session() ? refreshUnread(queryClient) : undefined,
  });
}

// A queued choice must roll back to the last confirmed value, not an earlier optimistic one.
type PendingSettings = {
  version: number;
  saved: NotificationSettings | undefined;
  latest: number;
};
const pendingSettings = new WeakMap<QueryClient, PendingSettings>();

/** Saves the switch for news. The list and the number follow, because news is in neither while it is off. */
export function useSaveNotificationSettingsMutation() {
  const queryClient = useQueryClient();
  const showError = useErrorToast();
  const queryKey = notificationKeys.settings();
  const version = useAuthStore((state) => state.sessionVersion);

  return useMutation({
    mutationKey: notificationKeys.settings(),
    // One after the other, so the last choice wins.
    scope: { id: 'notification-settings-' + String(version) },
    mutationFn: (settings: NotificationSettings) => {
      if (version !== session()) {
        throw new Error('Notification session ended');
      }
      return saveNotificationSettings(settings);
    },
    onMutate: async (settings) => {
      let pending = pendingSettings.get(queryClient);
      if (pending?.version !== version) {
        pending = {
          version,
          saved: queryClient.getQueryData<NotificationSettings>(queryKey),
          latest: 0,
        };
        pendingSettings.set(queryClient, pending);
      }
      const choice = ++pending.latest;
      await queryClient.cancelQueries({ queryKey });
      if (version !== session()) {
        throw new Error('Notification session ended');
      }
      if (choice === pending.latest) {
        queryClient.setQueryData<NotificationSettings>(queryKey, settings);
      }
      return { pending, choice };
    },
    onSuccess: (saved, _settings, context) => {
      if (context.pending.version === session()) {
        context.pending.saved = saved;
      }
    },
    onError: (error, _settings, context) => {
      if (context?.pending.version !== session()) {
        return;
      }
      if (context.choice === context.pending.latest) {
        queryClient.setQueryData<NotificationSettings>(queryKey, (current) =>
          current === undefined ? undefined : context.pending.saved,
        );
      }
      showError(error);
    },
    onSettled: (_data, _error, _settings, context) => {
      if (context?.pending.version !== session() || context.choice !== context.pending.latest) {
        return;
      }
      pendingSettings.delete(queryClient);
      return queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}
