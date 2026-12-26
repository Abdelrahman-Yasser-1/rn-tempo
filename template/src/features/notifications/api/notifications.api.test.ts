import { tokenStore } from '@services/secure-storage/tokenStore';
import { MOCK_ACCESS_TOKEN, MOCK_REFRESH_TOKEN } from '@test-utils/seed';

import {
  fetchNotifications,
  fetchNotificationSettings,
  fetchUnreadCount,
  readAllNotifications,
  readNotification,
  removeNotification,
  saveNotificationSettings,
} from './notifications.api';

// These run against the local backend, so they also prove that `backend/` has the shape of the server.
beforeEach(async () => {
  await tokenStore.setTokens({ accessToken: MOCK_ACCESS_TOKEN, refreshToken: MOCK_REFRESH_TOKEN });
});

const idsOf = ({ notifications }: Awaited<ReturnType<typeof fetchNotifications>>) =>
  notifications.map(({ id }) => id);

describe('notifications API', () => {
  test('AC-1: the newest comes first, and the pages follow each other without a gap', async () => {
    const first = await fetchNotifications();
    expect(idsOf(first)).toEqual(Array.from({ length: 20 }, (_, index) => 36 - index));
    expect(first.next).toBe(17);
    expect(first.notifications[1]).toEqual({
      id: 35,
      title: 'Try a new look',
      body: 'The app has new color themes. Choose the one you like.',
      link: 'settings/theme',
      topic: 'news',
      read: false,
      createdAt: '2026-12-24T13:20:00.000Z',
    });

    const second = await fetchNotifications(first.next);
    expect(idsOf(second)).toEqual(Array.from({ length: 16 }, (_, index) => 16 - index));
    expect(second.next).toBeNull();
  });

  test('AC-4: reading, removing and reading all change the unread number', async () => {
    expect(await fetchUnreadCount()).toEqual({ unread: 7 });
    await readNotification(36);
    await removeNotification(35);
    expect(await fetchUnreadCount()).toEqual({ unread: 5 });
    await readAllNotifications();
    expect(await fetchUnreadCount()).toEqual({ unread: 0 });
    expect(idsOf(await fetchNotifications())).not.toContain(35);
  });

  test('AC-9: the switch for news is saved', async () => {
    expect(await fetchNotificationSettings()).toEqual({ news: true });
    expect(await saveNotificationSettings({ news: false })).toEqual({ news: false });
    expect(await fetchNotificationSettings()).toEqual({ news: false });
  });
});
