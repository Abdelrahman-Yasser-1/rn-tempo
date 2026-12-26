import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { useRemoveNotificationMutation } from '@features/notifications/api/mutations';
import { UNDO_MS } from '@features/notifications/constants';
import { useChangesStore } from '@features/notifications/store/changes.store';
import type { Notification } from '@features/notifications/types';
import { toast } from '@services/toast/toast';

/**
 * Removes a notification with Undo. The server cannot bring one back, so it hears about it only
 * when Undo is gone: after the toast, when another toast takes its place, or when the app is left.
 */
export function useRemoveNotification() {
  const { t } = useTranslation('notifications');
  const { mutate } = useRemoveNotificationMutation();

  return useCallback(
    (notification: Readonly<Pick<Notification, 'id' | 'read'>>, undoMs = UNDO_MS) => {
      const { id } = notification;
      const { hold, takeWaiting, restore } = useChangesStore.getState();
      // The phone may close an app that is in the background, and then nothing would be sent.
      const subscription = AppState.addEventListener('change', (status) => {
        if (status === 'background') {
          toast.hide();
        }
      });
      // Before `hold`: this ends the toast of the row that was removed before.
      toast.show({
        title: t('removed.title'),
        durationMs: undoMs,
        actions: [
          {
            label: t('removed.undo'),
            onPress: () => {
              restore(id);
            },
          },
        ],
        onHide: () => {
          subscription.remove();
          if (takeWaiting(id)) {
            mutate(id);
          }
        },
      });
      hold(notification);
    },
    [mutate, t],
  );
}
