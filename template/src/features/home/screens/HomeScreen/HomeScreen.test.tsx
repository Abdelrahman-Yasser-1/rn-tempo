import { useNavigation } from '@react-navigation/native'; // @tempo-feature:samples
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack'; // @tempo-feature:notification-center
import { onlineManager } from '@tanstack/react-query';
import { screen } from '@testing-library/react-native';
import { waitFor } from '@testing-library/react-native'; // @tempo-feature:samples
import { http, HttpResponse } from 'msw';

import { useAuthStore } from '@features/auth';
import type { HomeStackParamList } from '@navigation/types';
import { useNetworkStore } from '@services/network/network';
import { Button } from '@shared/components/Button'; // @tempo-feature:notification-center
import { Header } from '@shared/components/Header'; // @tempo-feature:samples
import { Text } from '@shared/components/Text'; // @tempo-feature:cms
import { createNotifications } from '@test-utils/factories/notification'; // @tempo-feature:notification-center
import { createUser } from '@test-utils/factories/user';
import { serveNotifications } from '@test-utils/msw/notifications'; // @tempo-feature:notification-center
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { HomeScreen } from './HomeScreen';

const Stack = createNativeStackNavigator<HomeStackParamList>();

// @tempo-feature:samples:start
/** Stands in for the samples list so Home's navigation can be observed and returned from. */
function ItemsListStub() {
  const navigation = useNavigation();
  return <Header title="Items list stub" onBack={navigation.goBack} />;
}

// @tempo-feature:samples:end
// @tempo-feature:cms:start
/** Stands in for What's new so the Home entry's navigation can be observed. */
function WhatsNewStub() {
  return <Text>What's new stub</Text>;
}

// @tempo-feature:cms:end
// @tempo-feature:notification-center:start
/** Stands in for the notifications so the bell's navigation can be observed and returned from. */
function NotificationsStub({
  navigation,
}: Readonly<NativeStackScreenProps<HomeStackParamList, 'Notifications'>>) {
  return <Button title="Leave the stub" onPress={navigation.goBack} />;
}

// @tempo-feature:notification-center:end
/** A real native stack, so focus and navigation behave as they do in the app. */
function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Home" component={HomeScreen} />
      {/* @tempo-feature:samples:start */}
      <Stack.Screen name="ItemsList" component={ItemsListStub} />
      {/* @tempo-feature:samples:end */}
      {/* @tempo-feature:cms:start */}
      <Stack.Screen name="WhatsNew" component={WhatsNewStub} />
      {/* @tempo-feature:cms:end */}
      {/* @tempo-feature:notification-center:start */}
      <Stack.Screen name="Notifications" component={NotificationsStub} />
      {/* @tempo-feature:notification-center:end */}
    </Stack.Navigator>
  );
}

/** Serves `/auth/me` with a user of the given first name and counts the calls. */
function mockCurrentUser(firstName: string) {
  const handler = jest.fn(() => HttpResponse.json(createUser({ firstName })));
  server.use(http.get('*/auth/me', handler));
  return handler;
}

beforeEach(() => {
  useNetworkStore.setState({ isConnected: true, isInternetReachable: true });
  useAuthStore.setState({
    status: 'signedIn',
    user: createUser({ firstName: 'Stored' }),
    pendingLink: null,
  });
});

describe('HomeScreen', () => {
  test('AC-1: greets the signed-in user by first name', async () => {
    mockCurrentUser('Ada');

    await renderWithProviders(<HomeStack />);

    expect(await screen.findByText('Hello, Ada')).toBeOnTheScreen();
  });

  test('falls back to the stored user name when the current user cannot be fetched', async () => {
    server.use(http.get('*/auth/me', () => HttpResponse.json({}, { status: 500 })));

    await renderWithProviders(<HomeStack />);

    expect(await screen.findByText('Hello, Stored')).toBeOnTheScreen();
  });

  test('uses a plain greeting when no user is known', async () => {
    useAuthStore.setState({ user: null });
    server.use(http.get('*/auth/me', () => HttpResponse.json({}, { status: 500 })));

    await renderWithProviders(<HomeStack />);

    expect(await screen.findByText('Hello')).toBeOnTheScreen();
  });

  test('AC-2: shows the offline banner while the device is offline', async () => {
    useNetworkStore.setState({ isConnected: false, isInternetReachable: false });

    await renderWithProviders(<HomeStack />);

    expect(screen.getByRole('alert')).toHaveTextContent('You are offline');
  });

  test('AC-2: hides the offline banner while the device is online', async () => {
    await renderWithProviders(<HomeStack />);

    expect(screen.queryByText('You are offline')).not.toBeOnTheScreen();
  });
  // @tempo-feature:samples:start

  test('AC-3: regaining focus refetches the current user, but the first focus does not', async () => {
    const currentUser = mockCurrentUser('Ada');
    const { user } = await renderWithProviders(<HomeStack />);
    await screen.findByText('Hello, Ada');
    expect(currentUser).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole('button', { name: 'Browse items' }));
    expect(await screen.findByText('Items list stub')).toBeOnTheScreen();
    expect(currentUser).toHaveBeenCalledTimes(1);

    await user.press(screen.getByRole('button', { name: 'Back' }));

    await waitFor(() => {
      expect(currentUser).toHaveBeenCalledTimes(2);
    });
  });

  test('AC-5: shows the best rated items', async () => {
    mockCurrentUser('Ada');
    await renderWithProviders(<HomeStack />);

    expect(await screen.findByRole('button', { name: 'Office chair, $140.00' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Best rated' })).toBeOnTheScreen();
  });

  test('AC-4: Browse items opens ItemsList', async () => {
    mockCurrentUser('Ada');
    const { user } = await renderWithProviders(<HomeStack />);

    await user.press(screen.getByRole('button', { name: 'Browse items' }));

    expect(await screen.findByText('Items list stub')).toBeOnTheScreen();
  });
  // @tempo-feature:samples:end
  // @tempo-feature:cms:start

  test("AC-C-3: the What's new entry opens the announcements", async () => {
    mockCurrentUser('Ada');
    const { user } = await renderWithProviders(<HomeStack />);

    await user.press(screen.getByRole('button', { name: "What's new" }));

    expect(await screen.findByText("What's new stub")).toBeOnTheScreen();
  });
  // @tempo-feature:cms:end
  // @tempo-feature:notification-center:start

  test('AC-7: the bell says how many are unread and opens the notifications', async () => {
    const { rows } = serveNotifications(createNotifications(120));
    const { user } = await renderWithProviders(<HomeStack />);
    const bell = await screen.findByRole('button', { name: 'Notifications, 120 unread' });
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the mark says nothing by itself
    expect(screen.getByTestId('home.notifications.dot')).toBeOnTheScreen();

    await user.press(bell);
    const leave = await screen.findByRole('button', { name: 'Leave the stub' });
    rows.splice(1);
    await user.press(leave);

    expect(
      await screen.findByRole('button', { name: 'Notifications, 1 unread' }),
    ).toBeOnTheScreen();
  });

  test('AC-7: with nothing unread the bell has no mark', async () => {
    serveNotifications([]);
    await renderWithProviders(<HomeStack />);
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    // eslint-disable-next-line rn-tempo/discouraged-syntax -- the mark says nothing by itself
    expect(screen.queryByTestId('home.notifications.dot')).not.toBeOnTheScreen();
  });
  // @tempo-feature:notification-center:end
});

test('AC-4: offers a retry when the user is missing offline', async () => {
  useAuthStore.setState({ status: 'signedIn', user: null });
  try {
    onlineManager.setOnline(false);
    await renderWithProviders(<HomeScreen />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  } finally {
    onlineManager.setOnline(true);
  }
});
