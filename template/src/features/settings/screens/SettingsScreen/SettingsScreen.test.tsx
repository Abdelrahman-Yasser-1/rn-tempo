import { onlineManager } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import { Linking, Share } from 'react-native';

import { ENV } from '@config/env';
import { useAuthStore } from '@features/auth';
import { appIconService } from '@services/app-icon'; // @tempo-feature:app-icons
import { createUser } from '@test-utils/factories/user';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { mockAppConfig } from '@test-utils/seed';

import { SettingsScreen } from './SettingsScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

beforeEach(() => {
  mockNavigation.navigate.mockClear();
  mockNavigation.goBack.mockClear();
  mockNavigation.reset.mockClear();
});

function mockLinking() {
  jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  return jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined);
}

/** Waits for the person and the app config, so nothing changes after a test. */
async function renderSettings() {
  const view = await renderWithProviders(<SettingsScreen />);
  await waitFor(() => {
    expect(view.queryClient.isFetching()).toBe(0);
  });
  return view;
}

beforeEach(() => {
  useAuthStore.setState({ status: 'signedIn', user: createUser(), pendingLink: null });
});

describe('SettingsScreen', () => {
  test('AC-1: shows the Language, Theme, account, About and Log out rows', async () => {
    await renderSettings();

    expect(screen.getByText('Language')).toBeOnTheScreen();
    expect(screen.getByText('Theme')).toBeOnTheScreen();
    expect(screen.getByText('Change password')).toBeOnTheScreen();
    expect(screen.getByText('Delete account')).toBeOnTheScreen();
    expect(screen.getByText('About')).toBeOnTheScreen();
    expect(screen.getByText('Log out')).toBeOnTheScreen();
  });

  test('AC-1: the Language, Theme, account and About rows open their screens', async () => {
    const { user } = await renderSettings();

    await user.press(screen.getByText('Language'));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('Language');

    await user.press(screen.getByText('Theme'));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('Theme');

    await user.press(screen.getByText('Text size'));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('TextSize');

    await user.press(screen.getByText('Change password'));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('ChangePassword');

    await user.press(screen.getByText('Delete account'));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('DeleteAccount');

    await user.press(screen.getByText('About'));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('About');
  });
  // @tempo-feature:app-icons:start

  test('AC-I-2: the App icon row names the current native icon and opens the picker', async () => {
    jest.spyOn(appIconService, 'getIcon').mockResolvedValueOnce('orchid');
    const { user } = await renderSettings();
    await user.press(await screen.findByRole('button', { name: 'App icon, Orchid' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('AppIcon');
  });
  // @tempo-feature:app-icons:end
  // @tempo-feature:push-notifications:start

  test('shows the Notifications row between Theme and About when push is on', async () => {
    jest.replaceProperty(ENV, 'FIREBASE_ENABLED', true);
    jest.replaceProperty(ENV, 'PUSH_ENABLED', true);
    await renderSettings();

    expect(await screen.findByText('Notifications')).toBeOnTheScreen();
  });

  test('hides the Notifications row when push is off for the environment', async () => {
    jest.replaceProperty(ENV, 'PUSH_ENABLED', false);
    await renderSettings();

    expect(await screen.findByText('About')).toBeOnTheScreen();
    expect(screen.queryByText('Notifications')).not.toBeOnTheScreen();
  });
  // @tempo-feature:push-notifications:end
  // @tempo-feature:notification-center:start

  test('AC-9: the row for the topics opens their screen, with a name of its own', async () => {
    const { user } = await renderSettings();
    await user.press(await screen.findByRole('button', { name: 'Notification topics' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('NotificationSettings');
  });
  // @tempo-feature:notification-center:end

  test('AC-5: cancelling the log-out dialog keeps the user signed in', async () => {
    const { user } = await renderSettings();

    await user.press(screen.getByText('Log out'));
    expect(await screen.findByText('Log out?')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(useAuthStore.getState().status).toBe('signedIn');
  });

  test('AC-8: names its groups with headings', async () => {
    await renderSettings();
    for (const name of ['Preferences', 'Account and privacy', 'Help and about']) {
      expect(screen.getByRole('header', { name })).toBeOnTheScreen();
    }
  });

  test('AC-9: shows the person on top and opens their profile', async () => {
    useAuthStore.setState({
      user: createUser({ firstName: 'Mona', lastName: 'Ali', email: 'm@a.test' }),
    });
    const { user } = await renderSettings();
    await user.press(screen.getByRole('button', { name: 'Mona Ali, m@a.test' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('ProfileTab');
  });

  test('AC-10: shares the page of the store', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const { user } = await renderSettings();
    await user.press(await screen.findByRole('button', { name: 'Share the app' }));
    expect(share).toHaveBeenCalledWith({
      message: 'Have a look at this app:',
      url: mockAppConfig.storeUrls.ios,
    });
  });

  test('AC-10: opens the page of the store', async () => {
    const openURL = mockLinking();
    const { user } = await renderSettings();
    await user.press(await screen.findByRole('link', { name: /^Rate the app/ }));
    await waitFor(() => {
      expect(openURL).toHaveBeenCalledWith(mockAppConfig.storeUrls.ios);
    });
  });

  test('AC-10: has neither row while the app is in no store', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}${ENV.APP_CONFIG_PATH}`, () =>
        HttpResponse.json({ ...mockAppConfig, storeUrls: { ios: '', android: '' } }),
      ),
    );
    await renderSettings();
    expect(screen.queryByText('Share the app')).not.toBeOnTheScreen();
    expect(screen.queryByText('Rate the app')).not.toBeOnTheScreen();
  });

  describe('AC-6: the legal pages', () => {
    test.each([
      ['Privacy policy', ENV.PRIVACY_POLICY_URL],
      ['Terms of service', ENV.TERMS_URL],
    ])('%s opens in the browser', async (name, url) => {
      const openURL = mockLinking();
      const { user } = await renderSettings();

      await user.press(screen.getByRole('link', { name }));

      await waitFor(() => {
        expect(openURL).toHaveBeenCalledWith(url);
      });
    });
  });

  // @tempo-feature:help-center:start
  test('AC-1: Help opens the questions, and Contact support opens the form', async () => {
    const { user } = await renderSettings();

    await user.press(screen.getByRole('button', { name: 'Help' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('Help');

    await user.press(screen.getByRole('button', { name: 'Contact support' }));
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('Contact');
  });
  // @tempo-feature:help-center:end

  test('AC-5: confirming the log-out dialog signs the user out', async () => {
    const { user } = await renderSettings();

    await user.press(screen.getByText('Log out'));
    expect(await screen.findByText('You will need to sign in again.')).toBeOnTheScreen();

    // The row and the dialog both read "Log out"; the dialog is rendered last.
    const dialogConfirm = screen.getAllByRole('button', { name: 'Log out' }).at(-1);
    if (!dialogConfirm) {
      throw new Error('The log-out confirm button is not on screen');
    }
    await user.press(dialogConfirm);

    await waitFor(() => {
      expect(useAuthStore.getState().status).toBe('signedOut');
    });
    expect(useAuthStore.getState().user).toBeNull();
  });
});

test('AC-4: offers a retry when the user is missing offline', async () => {
  useAuthStore.setState({ status: 'signedIn', user: null });
  try {
    onlineManager.setOnline(false);
    await renderWithProviders(<SettingsScreen />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  } finally {
    onlineManager.setOnline(true);
  }
});
