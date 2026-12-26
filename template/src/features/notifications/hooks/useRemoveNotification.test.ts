import { waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import Toast from 'react-native-toast-message';

import { useAuthStore } from '@features/auth';
import { useNotificationsInfiniteQuery } from '@features/notifications/api/queries';
import { useChangesStore } from '@features/notifications/store/changes.store';
import { applyChanges } from '@features/notifications/utils/applyChanges';
import { toast } from '@services/toast/toast';
import { actAsync } from '@test-utils/act';
import { createNotifications } from '@test-utils/factories/notification';
import { refuse, serveNotifications } from '@test-utils/msw/notifications';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';

import { useRemoveNotification } from './useRemoveNotification';
import { useUnreadCount } from './useUnreadCount';

// The library draws the toast. What it would show is read from here.
const showToast = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
const hideToast = jest.spyOn(Toast, 'hide').mockReturnValue(undefined);
const addListener = jest.spyOn(AppState, 'addEventListener');

function useList() {
  const { data } = useNotificationsInfiniteQuery('en');
  const changes = useChangesStore();
  const rows = applyChanges(data?.pages.flatMap((page) => page.notifications) ?? [], changes);
  return { rows, unread: useUnreadCount(), remove: useRemoveNotification() };
}

async function renderList() {
  const backend = serveNotifications(createNotifications(3));
  const { result, queryClient, unmount } = await renderHookWithProviders(useList, {
    authenticated: true,
  });
  await waitFor(() => {
    expect(result.current).toMatchObject({ rows: [{ id: 3 }, { id: 2 }, { id: 1 }], unread: 3 });
  });
  return {
    ...backend,
    queryClient,
    unmount,
    /** The ids on the screen and the unread number. */
    shown: () => [result.current.rows.map(({ id }) => id), result.current.unread],
    remove: (id: number) =>
      actAsync(() => {
        result.current.remove({ id, read: false });
      }),
  };
}

/** What happens when the time of the toast is over. */
const endToast = () => actAsync(toast.hide);

const pressUndo = () =>
  actAsync(() => {
    const props = showToast.mock.lastCall?.[0].props as { actions: { onPress: () => void }[] };
    props.actions[0]?.onPress();
    toast.hide();
  });

const setAppState = (status: 'inactive' | 'background') =>
  actAsync(() => {
    for (const [type, listener] of addListener.mock.calls) {
      if (type === 'change') {
        listener(status);
      }
    }
  });

beforeEach(() => {
  // In this order: what the last test removed must not be sent now.
  useChangesStore.getState().reset();
  toast.hide();
  jest.clearAllMocks();
});

describe('useRemoveNotification', () => {
  test('AC-5: the row and its number go at once, and nothing is sent while Undo is there', async () => {
    const { sent, shown, remove } = await renderList();
    await remove(2);

    expect(shown()).toEqual([[3, 1], 2]);
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ text1: 'Notification removed', visibilityTime: 6000 }),
    );
    expect(sent).toEqual([]);
  });

  test('AC-5: it is sent once when the toast is gone', async () => {
    const { sent, shown, remove } = await renderList();
    await remove(2);
    await endToast();
    await endToast();

    await waitFor(() => {
      expect(sent).toEqual(['DELETE 2']);
    });
    expect(shown()).toEqual([[3, 1], 2]);
  });

  test('AC-5: Undo brings the row and its number back, and nothing is ever sent', async () => {
    const { sent, shown, remove } = await renderList();
    await remove(2);
    await pressUndo();
    await endToast();

    expect(shown()).toEqual([[3, 2, 1], 3]);
    expect(sent).toEqual([]);
  });

  test('AC-5: a refresh while Undo is there does not bring the row back', async () => {
    const { shown, remove, queryClient } = await renderList();
    await remove(2);
    await actAsync(() => {
      void queryClient.refetchQueries({ queryKey: ['notifications'] });
    });
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });

    expect(shown()).toEqual([[3, 1], 2]);
  });

  test('AC-5: removing another one sends the first and offers Undo for the second', async () => {
    const { sent, shown, remove } = await renderList();
    await remove(3);
    await remove(1);
    await waitFor(() => {
      expect(sent).toEqual(['DELETE 3']);
    });
    expect(shown()).toEqual([[2], 1]);

    await pressUndo();

    await waitFor(() => {
      expect(shown()).toEqual([[2, 1], 2]);
    });
    expect(sent).toEqual(['DELETE 3']);
  });

  test('AC-5: leaving the app sends it, because a closed app cannot send later', async () => {
    const { sent, remove } = await renderList();
    await remove(2);
    await setAppState('inactive');
    expect(hideToast).not.toHaveBeenCalled();

    await setAppState('background');

    expect(hideToast).toHaveBeenCalled();
    await waitFor(() => {
      expect(sent).toEqual(['DELETE 2']);
    });
  });

  test('AC-5: leaving the screen keeps Undo, and it is still sent afterwards', async () => {
    const { sent, remove, unmount } = await renderList();
    await remove(2);
    await unmount();
    expect(hideToast).not.toHaveBeenCalled();
    await endToast();

    await waitFor(() => {
      expect(sent).toEqual(['DELETE 2']);
    });
  });

  test('AC-5: the row comes back with a message when the server refuses', async () => {
    const { shown, remove } = await renderList();
    refuse('delete', '/:id');
    await remove(2);
    await endToast();

    await waitFor(() => {
      expect(shown()).toEqual([[3, 2, 1], 3]);
    });
    expect(showToast).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error' }));
  });

  test('AC-5: one that the team took back in the meantime is gone, without a message', async () => {
    const { rows, sent, shown, remove } = await renderList();
    await remove(2);
    rows.splice(1, 1);
    await endToast();

    await waitFor(() => {
      expect(sent).toEqual(['DELETE 2']);
    });
    expect(shown()).toEqual([[3, 1], 2]);
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  test('AC-10: signing out sends nothing and takes Undo away', async () => {
    const { sent, remove } = await renderList();
    await remove(2);
    await actAsync(() => {
      useAuthStore.setState({ status: 'signedOut', user: null });
    });

    expect(hideToast).toHaveBeenCalled();
    expect(sent).toEqual([]);
  });
});
