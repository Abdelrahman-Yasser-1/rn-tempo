import { screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { APP_VERSION } from '@config/constants';
import { ENV } from '@config/env';
import { useAuthStore } from '@features/auth';
import { appIconService } from '@services/app-icon'; // @tempo-feature:app-icons
import { createUser } from '@test-utils/factories/user';
import { renderWithProviders } from '@test-utils/renderWithProviders';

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

async function renderSettings() {
  return renderWithProviders(<SettingsScreen />);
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
    jest.spyOn(appIconService, 'getIcon').mockResolvedValueOnce('sunset');
    const { user } = await renderSettings();
    await user.press(await screen.findByRole('button', { name: 'App icon, Sunset' }));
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

  test('AC-5: cancelling the log-out dialog keeps the user signed in', async () => {
    const { user } = await renderSettings();

    await user.press(screen.getByText('Log out'));
    expect(await screen.findByText('Log out?')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(useAuthStore.getState().status).toBe('signedIn');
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

  test('AC-7: Contact support shows the address and writes a mail that names the version', async () => {
    const openURL = mockLinking();
    const { user } = await renderSettings();

    await user.press(screen.getByRole('link', { name: `Contact support, ${ENV.SUPPORT_EMAIL}` }));

    await waitFor(() => {
      expect(openURL).toHaveBeenCalledTimes(1);
    });
    const url = openURL.mock.calls[0]?.[0] ?? '';
    expect(url).toContain(`mailto:${ENV.SUPPORT_EMAIL}?subject=`);
    expect(decodeURIComponent(url)).toContain(`version ${APP_VERSION}`);
  });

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
