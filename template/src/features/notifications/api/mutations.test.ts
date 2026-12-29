import { focusManager } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { useAuthStore } from '@features/auth';
import { useUnreadCount } from '@features/notifications/hooks/useUnreadCount';
import { useChangesStore } from '@features/notifications/store/changes.store';
import { applyChanges } from '@features/notifications/utils/applyChanges';
import { toast } from '@services/toast/toast';
import { actAsync } from '@test-utils/act';
import { createNotification, createNotifications } from '@test-utils/factories/notification';
import { refuse, serveNotifications } from '@test-utils/msw/notifications';
import { server } from '@test-utils/msw/server';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';
import { settleRequests } from '@test-utils/requests';

import {
  useReadAllNotificationsMutation,
  useReadNotificationMutation,
  useSaveNotificationSettingsMutation,
} from './mutations';
import { useNotificationSettingsQuery, useNotificationsInfiniteQuery } from './queries';

const showToast = jest.spyOn(toast, 'show').mockImplementation(jest.fn());

function useEverything() {
  const query = useNotificationsInfiniteQuery('en');
  const changes = useChangesStore();
  const pages = query.data?.pages.flatMap(({ notifications }) => notifications) ?? [];
  return {
    query,
    rows: applyChanges(pages, changes),
    unread: useUnreadCount(),
    read: useReadNotificationMutation(),
    readAll: useReadAllNotificationsMutation(),
  };
}

async function renderEverything() {
  const { result, ...rest } = await renderHookWithProviders(useEverything, { authenticated: true });
  const unreadIds = () => result.current.rows.filter((row) => !row.read).map(({ id }) => id);
  await waitFor(() => {
    expect(result.current.query.isSuccess).toBe(true);
    expect(result.current.unread).toBeGreaterThan(0);
  });
  return { result, unreadIds, ...rest };
}

/** Holds an answer back until the returned function is called. */
function holdAnswer(method: 'get' | 'post' | 'put', path: string, body: object, status = 200) {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  server.use(
    http[method](`${ENV.API_BASE_URL}/notifications${path}`, async () => {
      await promise;
      return HttpResponse.json(body, { status });
    }),
  );
  return () => {
    resolve(undefined);
  };
}

beforeEach(() => {
  useChangesStore.getState().reset();
  showToast.mockClear();
});

describe('the pages', () => {
  test('AC-1: a message that arrives while somebody scrolls shows no row twice', async () => {
    const { rows } = serveNotifications(createNotifications(30));
    const { result } = await renderEverything();
    rows.push(createNotification({ id: 31 }));

    await actAsync(() => {
      void result.current.query.fetchNextPage();
    });

    await waitFor(() => {
      expect(result.current.rows).toHaveLength(30);
    });
    const ids = result.current.rows.map(({ id }) => id);
    expect(new Set(ids).size).toBe(30);
    expect(ids).not.toContain(31);
  });
});

describe('reading one', () => {
  test('AC-3: changes the row and the number at once, before the server answers', async () => {
    serveNotifications(createNotifications(3));
    const { result, unreadIds } = await renderEverything();
    const release = holdAnswer('post', '/:id/read', { success: true });

    await actAsync(() => {
      result.current.read.mutate(2);
    });

    expect(unreadIds()).toEqual([3, 1]);
    expect(result.current.unread).toBe(2);
    release();
    await waitFor(() => {
      expect(result.current.read.isSuccess).toBe(true);
    });
  });

  test('AC-3: a refusal from a previous session cannot undo the next user’s read', async () => {
    serveNotifications(createNotifications(3));
    const { result } = await renderEverything();
    const release = holdAnswer('post', '/:id/read', {}, 500);
    try {
      await actAsync(() => {
        result.current.read.mutate(2);
      });
      await waitFor(() => {
        expect(result.current.read.isPending).toBe(true);
      });
      await useAuthStore.getState().signOut();
      useChangesStore.getState().markRead(2);
      release();
      await waitFor(() => {
        expect(result.current.read.isError).toBe(true);
      });
      expect(useChangesStore.getState().readIds.has(2)).toBe(true);
    } finally {
      release();
    }
  });

  test('AC-3: goes back when the server refuses, without a message', async () => {
    serveNotifications(createNotifications(3));
    const { result, unreadIds } = await renderEverything();
    refuse('post', '/:id/read');

    await actAsync(() => {
      result.current.read.mutate(2);
    });

    await waitFor(() => {
      expect(unreadIds()).toEqual([3, 2, 1]);
    });
    expect(result.current.unread).toBe(3);
    expect(showToast).not.toHaveBeenCalled();
  });

  test('AC-3: a message that was taken back disappears', async () => {
    const { rows } = serveNotifications(createNotifications(3));
    const { result } = await renderEverything();
    rows.splice(1, 1);

    await actAsync(() => {
      result.current.read.mutate(2);
    });

    await waitFor(() => {
      expect(result.current.rows.map(({ id }) => id)).toEqual([3, 1]);
    });
    expect(result.current.unread).toBe(2);
  });

  test('AC-3: a page that was loading at that moment does not make it unread again', async () => {
    serveNotifications(createNotifications(25));
    const { result, unreadIds } = await renderEverything();
    const page = { notifications: createNotifications(5), next: null };
    const release = holdAnswer('get', '', page);
    await actAsync(() => {
      void result.current.query.fetchNextPage();
      result.current.read.mutate(25);
    });

    release();

    await waitFor(() => {
      expect(result.current.rows).toHaveLength(25);
    });
    expect(unreadIds()).not.toContain(25);
  });
});

describe('reading all', () => {
  test('AC-4: every row is read and the number is 0, before the server answers', async () => {
    serveNotifications(createNotifications(3));
    const { result, unreadIds } = await renderEverything();
    const release = holdAnswer('post', '/read-all', { success: true });

    await actAsync(() => {
      result.current.readAll.mutate(3);
    });

    await waitFor(() => {
      expect(result.current.unread).toBe(0);
    });
    expect(unreadIds()).toEqual([]);
    release();
    await waitFor(() => {
      expect(result.current.readAll.isSuccess).toBe(true);
    });
  });

  test('AC-4: goes back with a message when the server refuses', async () => {
    serveNotifications(createNotifications(3));
    const { result, unreadIds } = await renderEverything();
    refuse('post', '/read-all');

    await actAsync(() => {
      result.current.readAll.mutate(3);
    });

    await waitFor(() => {
      expect(unreadIds()).toEqual([3, 2, 1]);
    });
    await waitFor(() => {
      expect(result.current.unread).toBe(3);
    });
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
  });
});

describe('without any answer', () => {
  test('AC-4: the number goes back too when it cannot be asked again', async () => {
    serveNotifications(createNotifications(3));
    const { result, unreadIds } = await renderEverything();
    refuse('post', '/read-all');
    refuse('get', '/unread-count');

    await actAsync(() => {
      result.current.readAll.mutate(3);
    });

    await waitFor(() => {
      expect(result.current.readAll.isError).toBe(true);
    });
    expect(unreadIds()).toEqual([3, 2, 1]);
    expect(result.current.unread).toBe(3);
  });
});

describe('the unread number', () => {
  afterEach(() => {
    focusManager.setFocused();
  });

  test('AC-7: is loaded again when the app comes back', async () => {
    const { rows } = serveNotifications(createNotifications(1));
    const { result } = await renderEverything();
    rows.push(createNotification({ id: 2 }));

    await actAsync(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => {
      expect(result.current.unread).toBe(2);
    });
  });

  test.each([500, 404])('AC-10: a late %i changes nothing for the next person', async (status) => {
    serveNotifications(createNotifications(3));
    const { result, queryClient, unmount } = await renderEverything();
    const release = holdAnswer('post', '/:id/read', {}, status);
    await actAsync(() => {
      result.current.read.mutate(2);
    });

    await unmount();
    useAuthStore.setState({ status: 'signedOut', user: null });
    queryClient.clear();
    queryClient.setQueryData(['notifications', 'unread-count'], { unread: 5 });
    release();
    await settleRequests();

    expect(queryClient.getQueryData(['notifications', 'unread-count'])).toEqual({ unread: 5 });
    expect(useChangesStore.getState().hiddenIds.size).toBe(0);
  });
});

describe('the switch for news', () => {
  const useSettings = () => ({
    settings: useNotificationSettingsQuery(),
    save: useSaveNotificationSettingsMutation(),
  });

  test('AC-9: changes at once, and goes back with a message when the server refuses', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}/notifications/settings`, () =>
        HttpResponse.json({ news: true }),
      ),
    );
    const { result } = await renderHookWithProviders(useSettings, { authenticated: true });
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: true });
    });
    const release = holdAnswer('put', '/settings', {}, 500);

    await actAsync(() => {
      result.current.save.mutate({ news: false });
    });
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: false });
    });

    release();
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: true });
    });
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
  });

  test('AC-9: an earlier refusal cannot undo a third choice', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}/notifications/settings`, () =>
        HttpResponse.json({ news: true }),
      ),
    );
    const { result, queryClient } = await renderHookWithProviders(useSettings, {
      authenticated: true,
    });
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: true });
    });
    const first = holdAnswer('put', '/settings', {}, 500);
    await actAsync(() => {
      result.current.save.mutate({ news: false });
    });
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: false });
    });
    const later = holdAnswer('put', '/settings', { news: false });
    try {
      await actAsync(() => {
        result.current.save.mutate({ news: true });
      });
      await waitFor(() => {
        expect(result.current.settings.data).toEqual({ news: true });
      });
      await actAsync(() => {
        result.current.save.mutate({ news: false });
      });
      await waitFor(() => {
        expect(result.current.settings.data).toEqual({ news: false });
      });
      first();
      await waitFor(() => {
        expect(showToast).toHaveBeenCalled();
      });
      expect(queryClient.getQueryData(['notifications', 'settings'])).toEqual({ news: false });
    } finally {
      first();
      later();
    }
  });

  test('AC-9: two refusals restore the last saved choice', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}/notifications/settings`, () =>
        HttpResponse.json({ news: true }),
      ),
    );
    const { result, queryClient } = await renderHookWithProviders(useSettings, {
      authenticated: true,
    });
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: true });
    });
    const first = holdAnswer('put', '/settings', {}, 500);
    await actAsync(() => {
      result.current.save.mutate({ news: false });
    });
    await waitFor(() => {
      expect(result.current.settings.data).toEqual({ news: false });
    });
    const second = holdAnswer('put', '/settings', {}, 500);
    try {
      await actAsync(() => {
        result.current.save.mutate({ news: true });
      });
      await waitFor(() => {
        expect(result.current.settings.data).toEqual({ news: true });
      });
      first();
      await waitFor(() => {
        expect(showToast).toHaveBeenCalled();
      });
      expect(queryClient.getQueryData(['notifications', 'settings'])).toEqual({ news: true });
      second();
      await waitFor(() => {
        expect(result.current.save.isError).toBe(true);
      });
      expect(queryClient.getQueryData(['notifications', 'settings'])).toEqual({ news: true });
    } finally {
      first();
      second();
    }
  });

  test('AC-9: sign-out during cancellation cannot put settings back', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}/notifications/settings`, () =>
        HttpResponse.json({ news: true }),
      ),
    );
    const { result, queryClient } = await renderHookWithProviders(useSettings, {
      authenticated: true,
    });
    await waitFor(() => {
      expect(result.current.settings.isSuccess).toBe(true);
    });
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const cancel = jest.spyOn(queryClient, 'cancelQueries').mockReturnValueOnce(promise);
    try {
      await actAsync(() => {
        result.current.save.mutate({ news: false });
      });
      await waitFor(() => {
        expect(cancel).toHaveBeenCalled();
      });
      await useAuthStore.getState().signOut();
      queryClient.clear();
      const write = jest.spyOn(queryClient, 'setQueryData');
      await actAsync(() => {
        resolve(undefined);
      });
      await waitFor(() => {
        expect(result.current.save.isPending).toBe(false);
      });
      // Not the value itself: the hook is still mounted here and asks the server again.
      expect(write).not.toHaveBeenCalled();
    } finally {
      resolve(undefined);
      cancel.mockRestore();
    }
  });
});
