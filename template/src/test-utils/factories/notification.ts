import type { Notification } from '@features/notifications';

let sequence = 0;

/** Builds a valid `Notification`; pass overrides for the fields a test cares about. */
export function createNotification(overrides: Partial<Notification> = {}): Notification {
  sequence += 1;
  const label = String(sequence);
  return {
    id: sequence,
    title: `Notification ${label}`,
    body: `Text of notification ${label}`,
    link: null,
    topic: 'news',
    read: false,
    createdAt: '2026-12-24T16:30:00.000Z',
    ...overrides,
  };
}

/** `count` notifications, the newest first, with the ids `count` to 1. */
export function createNotifications(
  count: number,
  overrides: Partial<Notification> = {},
): Notification[] {
  return Array.from({ length: count }, (_, index) => {
    const id = count - index;
    return createNotification({ id, title: `Notification ${String(id)}`, ...overrides });
  });
}
