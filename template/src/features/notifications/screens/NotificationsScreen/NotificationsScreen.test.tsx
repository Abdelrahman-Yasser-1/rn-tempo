import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import Toast from 'react-native-toast-message';

import { ENV } from '@config/env';
import { useChangesStore } from '@features/notifications/store/changes.store';
import type { Notification } from '@features/notifications/types';
import { setNotificationPathCheck } from '@features/notifications/utils/notificationLinks';
import { useNetworkStore } from '@services/network/network';
import { toast } from '@services/toast/toast';
import { ToastHost } from '@shared/components';
import { actAsync } from '@test-utils/act';
import { createNotification, createNotifications } from '@test-utils/factories/notification';
import { refuse, serveNotifications } from '@test-utils/msw/notifications';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { NotificationsScreen } from './NotificationsScreen';

const showToast = jest.spyOn(Toast, 'show').mockReturnValue(undefined);
const hideToast = jest.spyOn(Toast, 'hide').mockReturnValue(undefined);
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();

const NOW = new Date('2026-12-24T18:30:00.000Z').getTime();

async function renderScreen(rows: Notification[], language: 'en' | 'ar' = 'en') {
  const backend = serveNotifications(rows);
  const view = await renderWithProviders(<NotificationsScreen />, {
    authenticated: true,
    language,
  });
  return { ...backend, ...view };
}

const row = (name: RegExp) => screen.findByLabelText(name);
/** From the list itself: the test tool stops at the swipe of a row, which declines the plain touch. */
// eslint-disable-next-line rn-tempo/discouraged-syntax -- a list has no role or name
const list = () => screen.findByTestId('notifications.list');
const pressUndo = () =>
  actAsync(() => {
    const props = showToast.mock.lastCall?.[0].props as { actions: { onPress: () => void }[] };
    props.actions[0]?.onPress();
  });

let clock: jest.SpyInstance;

beforeEach(() => {
  useChangesStore.getState().reset();
  toast.hide();
  useNetworkStore.setState({ isConnected: true, isInternetReachable: true });
  setNotificationPathCheck((path) => path === 'settings/theme');
  clock = jest.spyOn(Date, 'now').mockReturnValue(NOW);
  showToast.mockClear();
  openURL.mockClear();
});

afterEach(() => {
  clock.mockRestore();
});

describe('NotificationsScreen', () => {
  test('AC-2: a screen reader hears unread, the whole text and the time in words', async () => {
    await renderScreen([
      createNotification({ id: 2, title: 'Delivered', body: 'It is at your door.' }),
      createNotification({ id: 1, title: 'Hello', body: 'Welcome.', read: true }),
    ]);

    expect(await row(/Delivered/)).toHaveAccessibleName(
      'Unread. Delivered. It is at your door. 2 hours ago.',
    );
    expect(await row(/Hello/)).toHaveAccessibleName('Hello. Welcome. 2 hours ago.');
    expect(screen.getAllByText('2 hours ago')).toHaveLength(2);
  });

  test('AC-2: the time is in the language of the app', async () => {
    await renderScreen([createNotification({ title: 'Hello' })], 'ar');
    expect(await screen.findByText('قبل ساعتين')).toBeOnTheScreen();
  });

  test('AC-2: a message from a phone whose clock is behind is not in the future', async () => {
    await renderScreen([createNotification({ createdAt: '2026-12-24T19:30:00.000Z' })]);
    expect(await screen.findByText('now')).toBeOnTheScreen();
  });

  test('AC-1: the end of the list loads the next page', async () => {
    await renderScreen(createNotifications(25));
    await row(/Notification 25\./);
    await fireEvent(await list(), 'endReached');
    expect(await row(/Notification 5\./)).toBeOnTheScreen();
  });

  test('AC-1: pulling down shows a new message and the new number', async () => {
    const { rows } = await renderScreen(createNotifications(1));
    expect(await screen.findByText('1 unread')).toBeOnTheScreen();
    rows.push(createNotification({ id: 2, title: 'Fresh' }));

    await row(/Notification 1\./);
    await fireEvent(await list(), 'refresh');

    expect(await row(/Fresh/)).toBeOnTheScreen();
    expect(await screen.findByText('2 unread')).toBeOnTheScreen();
  });

  test('AC-3: pressing a row marks it as read and opens its link', async () => {
    const { sent, user } = await renderScreen([
      createNotification({ id: 1, title: 'New look', link: 'settings/theme' }),
    ]);
    await user.press(await row(/New look/));

    expect(await row(/^New look/)).toBeOnTheScreen();
    expect(openURL).toHaveBeenCalledWith(`${ENV.DEEP_LINK_SCHEME}://settings/theme`);
    await waitFor(() => {
      expect(sent).toEqual(['READ 1']);
    });
    expect(await screen.findByText('Everything is read')).toBeOnTheScreen();
  });

  test('AC-3: a row that is read opens its link again without asking the server', async () => {
    const { sent, user } = await renderScreen([
      createNotification({ title: 'New look', link: 'settings/theme', read: true }),
    ]);
    await user.press(await row(/New look/));
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });

  test('AC-3: an unknown link is not opened, and a read row with nothing to open is no button', async () => {
    const { user } = await renderScreen([createNotification({ title: 'Old', link: 'gone/away' })]);
    await user.press(await screen.findByRole('button', { name: /Old/ }));

    expect(openURL).not.toHaveBeenCalled();
    expect(await row(/^Old/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Old/ })).not.toBeOnTheScreen();
  });

  test('AC-4: "Mark all as read" reads everything, and then has nothing to do', async () => {
    const { sent, user } = await renderScreen(createNotifications(3));
    expect(await screen.findByText('3 unread')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Mark all as read' }));

    expect(await screen.findByText('Everything is read')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Unread/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
    await waitFor(() => {
      expect(sent).toEqual(['READ all']);
    });
  });

  test('AC-5: the action of a screen reader removes a row, and Undo brings it back', async () => {
    const { sent } = await renderScreen(createNotifications(2));
    const target = await row(/Notification 2\./);
    expect(target.props.accessibilityActions).toEqual([{ name: 'delete', label: 'Remove' }]);

    await fireEvent(target, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(screen.queryByLabelText(/Notification 2\./)).not.toBeOnTheScreen();
    // Finding a button by ear takes longer.
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ visibilityTime: 20_000 }));

    await pressUndo();
    expect(await row(/Notification 2\./)).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('AC-6: swiping a row away removes it', async () => {
    await renderScreen(createNotifications(2));
    await row(/Notification 2\./);
    await actAsync(() => {
      const pan = createGestureController<{ translationX: number }>('notifications.item-2.pan');
      pan.begin();
      pan.activate();
      pan.end({ translationX: -600 });
    });
    expect(screen.queryByLabelText(/Notification 2\./)).not.toBeOnTheScreen();
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({ text1: 'Notification removed', visibilityTime: 6000 }),
    );
  });

  test('AC-8: removing the last one shows the empty state', async () => {
    await renderScreen([createNotification({ title: 'Only' })]);
    await fireEvent(await row(/Only/), 'accessibilityAction', {
      nativeEvent: { actionName: 'delete' },
    });
    expect(await screen.findByText('No notifications')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeOnTheScreen();
  });

  test('AC-8: when most rows of a page are gone, the next page comes by itself', async () => {
    await renderScreen(createNotifications(25));
    await row(/Notification 25\./);
    await actAsync(() => {
      for (let id = 25; id > 14; id -= 1) {
        useChangesStore.getState().hide(id);
      }
    });
    expect(await row(/Notification 5\./)).toBeOnTheScreen();
  });

  test('AC-8: a failed load says so, and Retry loads the list', async () => {
    serveNotifications([]);
    refuse('get', '');
    const { user } = await renderWithProviders(<NotificationsScreen />, { authenticated: true });
    expect(await screen.findByText('Something went wrong')).toBeOnTheScreen();

    server.resetHandlers();
    serveNotifications([createNotification({ title: 'Here again' })]);
    await user.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await row(/Here again/)).toBeOnTheScreen();
  });

  test('AC-8: a loaded list stays when loading it again fails', async () => {
    const { queryClient } = await renderScreen(createNotifications(2));
    await row(/Notification 2\./);
    refuse('get', '');

    await actAsync(() => {
      void queryClient.refetchQueries({ queryKey: ['notifications', 'list'] });
    });
    await waitFor(() => {
      expect(queryClient.getQueryState(['notifications', 'list', 'en'])?.status).toBe('error');
    });

    expect(await row(/Notification 2\./)).toBeOnTheScreen();
    expect(screen.queryByText('Something went wrong')).not.toBeOnTheScreen();
  });

  test('AC-8: without a connection a banner says so', async () => {
    useNetworkStore.setState({ isConnected: false, isInternetReachable: false });
    await renderScreen([]);
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the banner has no name of its own
    expect(await screen.findByTestId('notifications.offline-banner')).toBeOnTheScreen();
  });

  // Last, because it takes the real toast instead of the spies.
  test('AC-5: Undo of the real toast brings the row back, and nothing is sent', async () => {
    showToast.mockRestore();
    hideToast.mockRestore();
    const { sent } = serveNotifications(createNotifications(2));
    const { user } = await renderWithProviders(
      <>
        <NotificationsScreen />
        <ToastHost />
      </>,
      { authenticated: true },
    );
    await fireEvent(await row(/Notification 2\./), 'accessibilityAction', {
      nativeEvent: { actionName: 'delete' },
    });
    await user.press(await screen.findByRole('button', { name: 'Undo' }));

    expect(await row(/Notification 2\./)).toBeOnTheScreen();
    expect(screen.getByText('2 unread')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });
});
