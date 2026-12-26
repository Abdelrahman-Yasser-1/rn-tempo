import type { Notification } from '@features/notifications/types';

/** What the person did here that the loaded pages may not show yet. */
export type NotificationChanges = Readonly<{
  readIds: ReadonlySet<number>;
  /** Everything up to this id was marked as read. */
  readUpTo: number;
  /** Removed, or waiting for the end of Undo. */
  hiddenIds: ReadonlySet<number>;
}>;

/** The rows to show: what the server sent, with the changes of the person on top. */
export function applyChanges(
  notifications: readonly Notification[],
  { readIds, readUpTo, hiddenIds }: NotificationChanges,
): Notification[] {
  return notifications
    .filter(({ id }) => !hiddenIds.has(id))
    .map((notification) =>
      !notification.read && (notification.id <= readUpTo || readIds.has(notification.id))
        ? { ...notification, read: true }
        : notification,
    );
}
