import { screen, waitFor } from '@testing-library/react-native';
import * as Keychain from 'react-native-keychain';

import { AppLockRow } from '@features/app-lock/components/AppLockRow';
import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import { useAuthStore } from '@features/auth';
import { personCheck } from '@services/secure-storage/personCheck';
import { initStorage, storage } from '@services/storage/storage';
import { createUser } from '@test-utils/factories/user';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { AppLockScreen } from './AppLockScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const prompt = { title: 'Unlock the app', cancel: 'Cancel' };
const lockAfter = () => useAppLockStore.getState().lockAfter;
const theSwitch = () => screen.getByRole('switch', { name: 'Lock the app' });

async function renderTurnedOn() {
  await personCheck.setUp(prompt);
  useAppLockStore.getState().turnOn();
  return renderWithProviders(<AppLockScreen />);
}

beforeEach(async () => {
  await initStorage();
  storage.clearAll();
  mockNavigation.navigate.mockClear();
  useAuthStore.setState({ status: 'signedIn', user: createUser(), pendingLink: null });
  useAppLockStore.getState().load();
});

describe('AppLockScreen', () => {
  test('AC-1: turns on after the phone knows the person', async () => {
    const { user } = await renderWithProviders(<AppLockScreen />);
    expect(theSwitch()).not.toBeChecked();
    expect(screen.queryByText('Lock the app after')).not.toBeOnTheScreen();
    await user.press(theSwitch());
    await waitFor(() => {
      expect(theSwitch()).toBeChecked();
    });
    expect(lockAfter()).toBe(60);
    expect(useAppLockStore.getState().isLocked).toBe(false);
  });

  test('AC-1: stays off when the person cancels', async () => {
    jest.mocked(Keychain.getGenericPassword).mockRejectedValueOnce(new Error('cancelled'));
    const { user } = await renderWithProviders(<AppLockScreen />);
    await user.press(theSwitch());
    await waitFor(() => {
      expect(useAppLockStore.getState().isAsking).toBe(false);
    });
    expect(theSwitch()).not.toBeChecked();
    expect(lockAfter()).toBeNull();
  });

  test('AC-1: says what is missing on a phone without a screen lock', async () => {
    jest.mocked(Keychain.isPasscodeAuthAvailable).mockResolvedValue(false);
    jest.mocked(Keychain.getSupportedBiometryType).mockResolvedValue(null);
    const { user } = await renderWithProviders(<AppLockScreen />);
    await user.press(theSwitch());
    expect(await screen.findByText(/Set a code, a face or a fingerprint/)).toBeOnTheScreen();
    expect(lockAfter()).toBeNull();
  });

  test('AC-3: the person chooses the time away', async () => {
    const { user } = await renderTurnedOn();
    expect(screen.getByRole('radio', { name: '1 minute away' })).toBeChecked();
    await user.press(screen.getByRole('radio', { name: '15 minutes away' }));
    expect(lockAfter()).toBe(900);
    expect(screen.getByRole('radio', { name: '15 minutes away' })).toBeChecked();
  });

  test('AC-6: turning off asks first', async () => {
    const { user } = await renderTurnedOn();
    jest.mocked(Keychain.getGenericPassword).mockRejectedValueOnce(new Error('cancelled'));
    await user.press(theSwitch());
    await waitFor(() => {
      expect(useAppLockStore.getState().isAsking).toBe(false);
    });
    expect(lockAfter()).toBe(60);
    await user.press(theSwitch());
    await waitFor(() => {
      expect(lockAfter()).toBeNull();
    });
    await waitFor(async () => {
      expect(await personCheck.check(prompt)).toBe('missing');
    });
  });
});

test('AC-1: the settings row says whether the lock is on and opens the screen', async () => {
  const { user, unmount } = await renderWithProviders(<AppLockRow />);
  expect(screen.getByText('Off')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: /App lock/ }));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('AppLock');
  await unmount();
  useAppLockStore.getState().turnOn();
  await renderWithProviders(<AppLockRow />);
  expect(screen.getByText('On')).toBeOnTheScreen();
});
