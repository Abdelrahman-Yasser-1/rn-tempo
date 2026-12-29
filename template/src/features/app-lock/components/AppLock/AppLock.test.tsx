import { act, screen, waitFor } from '@testing-library/react-native';
import { Keyboard, Platform } from 'react-native';
import * as Keychain from 'react-native-keychain';

import { useAppLockStore } from '@features/app-lock/store/appLock.store';
import { useAuthStore } from '@features/auth';
import { personCheck } from '@services/secure-storage/personCheck';
import { initStorage, storage } from '@services/storage/storage';
import { createUser } from '@test-utils/factories/user';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { AppLock } from './AppLock';

const mockPhone = {
  leave: jest.fn(),
  comeBack: jest.fn(),
  setContentHidden: jest.fn(),
};
jest.mock('@services/app-privacy', () => ({
  appPrivacy: {
    onLeave: (listener: () => void) => {
      mockPhone.leave.mockImplementation(listener);
      return jest.fn();
    },
    onReturn: (listener: (millisecondsAway: number) => void) => {
      mockPhone.comeBack.mockImplementation(listener);
      return jest.fn();
    },
    setContentHidden: (isHidden: boolean) => {
      mockPhone.setContentHidden(isHidden);
    },
  },
}));

// The cover is a picture without a word or a role, so only its testID finds it.
const cover = () => screen.queryByTestId('app-lock.cover'); // eslint-disable-line rn-tempo/discouraged-syntax -- see above

const logo = () => screen.queryByTestId('app-lock.logo', { includeHiddenElements: true }); // eslint-disable-line rn-tempo/discouraged-syntax -- see above

const TITLE = 'The app is locked';
const MINUTE = 60_000;
const prompt = { title: 'Unlock the app', cancel: 'Cancel' };
const readEntry = jest.mocked(Keychain.getGenericPassword);
const refuse = () =>
  readEntry.mockRejectedValueOnce(
    Object.assign(new Error('User canceled the operation.'), { code: '-128' }),
  );

/** The lock is on, and the app starts. */
async function startLocked() {
  useAppLockStore.getState().turnOn();
  useAppLockStore.getState().load();
  return renderWithProviders(<AppLock />);
}

/** The lock is on, and the person is in the app. */
async function startOpen() {
  const view = await startLocked();
  await waitFor(() => {
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });
  return view;
}

beforeEach(async () => {
  await initStorage();
  storage.clearAll();
  mockPhone.setContentHidden.mockClear();
  useAuthStore.setState({ status: 'signedIn', user: createUser(), pendingLink: null });
  useAppLockStore.getState().load();
  await personCheck.setUp(prompt);
  readEntry.mockClear();
});

describe('at start', () => {
  test('AC-1: draws nothing while the lock is off', async () => {
    await renderWithProviders(<AppLock />);
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(cover()).not.toBeOnTheScreen();
    expect(readEntry).not.toHaveBeenCalled();
  });

  test('AC-2: asks by itself and opens', async () => {
    await startOpen();
    expect(readEntry).toHaveBeenCalledTimes(1);
    expect(useAppLockStore.getState()).toMatchObject({ isLocked: false, isAsking: false });
  });

  test('AC-2: a failed check explains why the app stays locked', async () => {
    readEntry.mockRejectedValueOnce(new Error('no match'));
    await startLocked();
    expect(await screen.findByText('Could not verify your identity. Try again.')).toBeOnTheScreen();
  });

  test('AC-2: stays locked when the person cancels, and asks again with Unlock', async () => {
    refuse();
    const { user } = await startLocked();
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
    await waitFor(() => {
      expect(useAppLockStore.getState().isAsking).toBe(false);
    });
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    expect(screen.queryByText('Could not verify your identity. Try again.')).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => {
      expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    });
  });

  test('AC-5: explains a missing screen lock, and logging out is the way on', async () => {
    await personCheck.clear();
    const { user } = await startLocked();
    expect(await screen.findByText(/screen lock was changed or removed/)).toBeOnTheScreen();
    expect(screen.getByText(TITLE)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => {
      expect(useAuthStore.getState().status).toBe('signedOut');
    });
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });
});

describe('leaving and coming back', () => {
  test('AC-4: covers the app at once, and a short time away only lifts the cover', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await startOpen();
    dismiss.mockClear();
    await act(() => {
      mockPhone.leave();
    });
    expect(cover()).toBeOnTheScreen();
    expect(dismiss).toHaveBeenCalled();
    await act(() => {
      mockPhone.comeBack(1000);
    });
    expect(cover()).not.toBeOnTheScreen();
    expect(readEntry).toHaveBeenCalledTimes(1);
  });

  test('AC-10: the lock and its cover show the logo of the app', async () => {
    refuse();
    await startLocked();
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
    expect(logo()).toBeOnTheScreen();
  });

  test('AC-3: locks and asks again after the chosen time', async () => {
    await startOpen();
    refuse();
    await act(() => {
      mockPhone.leave();
      mockPhone.comeBack(MINUTE);
    });
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
    expect(readEntry).toHaveBeenCalledTimes(2);
  });

  test('AC-4: hides the content in the app switcher only while the lock is on', async () => {
    await renderWithProviders(<AppLock />);
    expect(mockPhone.setContentHidden).toHaveBeenLastCalledWith(false);
    await act(() => {
      useAppLockStore.getState().turnOn();
    });
    expect(mockPhone.setContentHidden).toHaveBeenLastCalledWith(true);
    await act(() => {
      useAppLockStore.getState().turnOff();
    });
    expect(mockPhone.setContentHidden).toHaveBeenLastCalledWith(false);
  });
});

test('AC-6: signing out forgets the setting and the entry', async () => {
  await startOpen();
  await act(async () => {
    await useAuthStore.getState().signOut();
  });
  expect(useAppLockStore.getState().lockAfter).toBeNull();
  await waitFor(async () => {
    expect(await personCheck.check(prompt)).toBe('missing');
  });
});

test('AC-4: covers the app on Android too', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  refuse();
  await startLocked();
  expect(await screen.findByText(TITLE)).toBeOnTheScreen();
  platform.restore();
});
