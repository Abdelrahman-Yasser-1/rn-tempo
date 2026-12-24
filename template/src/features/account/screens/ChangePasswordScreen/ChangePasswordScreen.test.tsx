import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { tokenStore } from '@services/secure-storage/tokenStore';
import { toast } from '@services/toast/toast';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { ChangePasswordScreen } from './ChangePasswordScreen';

const mockNavigation = { goBack: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

/** The toast is not under test here; the spy only records calls. */
function silenceToast(): void {
  // Intentionally empty.
}

let toastSpy: jest.SpyInstance;

beforeEach(async () => {
  jest.clearAllMocks();
  toastSpy = jest.spyOn(toast, 'show').mockImplementation(silenceToast);
  await tokenStore.setTokens({
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  });
});

afterEach(() => {
  toastSpy.mockRestore();
});

type Typed = Readonly<{ current: string; chosen: string; again?: string }>;

async function submit({ current, chosen, again = chosen }: Typed) {
  const view = await renderWithProviders(<ChangePasswordScreen />);
  await view.user.type(screen.getByLabelText('Current password'), current);
  await view.user.type(screen.getByLabelText('New password'), chosen);
  await view.user.type(screen.getByLabelText('Confirm new password'), again);
  await view.user.press(screen.getByRole('button', { name: 'Change password' }));
  return view;
}

describe('ChangePasswordScreen', () => {
  test('lays out the header and fields with the Maestro test IDs', async () => {
    await renderWithProviders(<ChangePasswordScreen />);

    /* eslint-disable rn-tempo/discouraged-syntax -- Maestro flows address these IDs */
    expect(screen.getByTestId('change-password-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('change-password.current-password-input')).toBeOnTheScreen();
    expect(screen.getByTestId('change-password.password-input')).toBeOnTheScreen();
    expect(screen.getByTestId('change-password.confirm-password-input')).toBeOnTheScreen();
    expect(screen.getByTestId('change-password.submit-button')).toBeOnTheScreen();
    /* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */
    expect(
      screen.getByText("You'll stay signed in here and be signed out on your other devices."),
    ).toBeOnTheScreen();
  });

  describe('AC-2: a wrong current password', () => {
    test.each([
      ['the server', 422, 'currentPassword'],
      ['the local backend', 400, 'body.currentPassword'],
    ])('is shown at its field when %s refuses it', async (_, status, path) => {
      server.use(
        http.post('*/auth/change-password', () =>
          HttpResponse.json({ errors: [{ path, message: 'wrong' }] }, { status }),
        ),
      );
      await submit({ current: 'not-mine-1', chosen: 'new-horse-22' });

      expect(await screen.findByText('Incorrect password.')).toBeOnTheScreen();
      expect(
        screen.queryByText('Some of the information you entered is invalid.'),
      ).not.toBeOnTheScreen();
      expect(tokenStore.getAccessToken()).toBe('mock-access-token');
      expect(mockNavigation.goBack).not.toHaveBeenCalled();
      expect(toastSpy).not.toHaveBeenCalled();
    });
  });

  test('two different new passwords send nothing', async () => {
    const requests = jest.fn(() => HttpResponse.json({}));
    server.use(http.post('*/auth/change-password', requests));
    await submit({ current: 'emilyspass', chosen: 'new-horse-22', again: 'new-horse-23' });

    expect(await screen.findByText('Passwords do not match.')).toBeOnTheScreen();
    expect(requests).not.toHaveBeenCalled();
  });

  test('a server error shows the generic message and keeps the session', async () => {
    server.use(http.post('*/auth/change-password', () => HttpResponse.json({}, { status: 500 })));
    await submit({ current: 'emilyspass', chosen: 'new-horse-22' });

    expect(
      await screen.findByText('Something went wrong on our side. Please try again later.'),
    ).toBeOnTheScreen();
    expect(tokenStore.getAccessToken()).toBe('mock-access-token');
  });

  // Last: it changes the password on the backend of this file.
  test('AC-1: a changed password keeps the person signed in, with new tokens', async () => {
    await submit({ current: 'emilyspass', chosen: 'new-horse-22' });

    await waitFor(() => {
      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
    expect(toastSpy).toHaveBeenCalledWith({ type: 'success', title: 'Password changed.' });
    expect(tokenStore.hasTokens()).toBe(true);
    expect(tokenStore.getAccessToken()).not.toBe('mock-access-token');
    expect(tokenStore.getRefreshToken()).not.toBe('mock-refresh-token');
  });
});
