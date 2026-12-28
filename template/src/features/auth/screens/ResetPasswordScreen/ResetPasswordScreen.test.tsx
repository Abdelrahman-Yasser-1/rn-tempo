import { screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import type { ComponentProps } from 'react';

import { forgotPassword } from '@features/auth/api/auth.api';
import { toast } from '@services/toast/toast';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { mockUser } from '@test-utils/seed';

import { ResetPasswordScreen } from './ResetPasswordScreen';

type Props = ComponentProps<typeof ResetPasswordScreen>;

const mockNavigation = { goBack: jest.fn(), popTo: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

/** The toast is not under test here; the spy only records calls. */
function silenceToast(): void {
  // Intentionally empty.
}

let toastSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  toastSpy = jest.spyOn(toast, 'show').mockImplementation(silenceToast);
});

afterEach(() => {
  toastSpy.mockRestore();
});

async function renderResetPassword() {
  const props = {
    route: {
      key: 'ResetPassword',
      name: 'ResetPassword',
      params: { email: mockUser.email, code: '123456' },
    },
  } as unknown as Props;
  const view = await renderWithProviders(<ResetPasswordScreen {...props} />);
  return view;
}

describe('ResetPasswordScreen', () => {
  test('lays out the header, title and fields with the Maestro test IDs', async () => {
    await renderResetPassword();

    /* eslint-disable rn-tempo/discouraged-syntax -- Maestro flows address these IDs */
    expect(screen.getByTestId('reset-password-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('reset-password.password-input')).toBeOnTheScreen();
    expect(screen.getByTestId('reset-password.confirm-password-input')).toBeOnTheScreen();
    expect(screen.getByTestId('reset-password.submit-button')).toBeOnTheScreen();
    /* eslint-enable rn-tempo/discouraged-syntax -- end of the block disabled above */
    expect(screen.getByRole('header', { name: 'Choose a new password' })).toBeOnTheScreen();
    expect(screen.getByText("You'll be signed out on all your devices.")).toBeOnTheScreen();
  });

  test('AC-11: a new password goes back to Login', async () => {
    await forgotPassword({ email: mockUser.email });
    const { user } = await renderResetPassword();

    await user.type(screen.getByLabelText('New password'), 'new-horse-22');
    await user.type(screen.getByLabelText('Confirm new password'), 'new-horse-22');
    await user.press(screen.getByRole('button', { name: 'Save password' }));

    await waitFor(() => {
      expect(mockNavigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Login' }] });
    });
  });

  test('a weak password shows what is missing', async () => {
    const { user } = await renderResetPassword();

    await user.type(screen.getByLabelText('New password'), 'short');
    await user.press(screen.getByRole('button', { name: 'Save password' }));

    expect(await screen.findByText('Use at least 8 characters.')).toBeOnTheScreen();
    expect(mockNavigation.reset).not.toHaveBeenCalled();
  });

  test('AC-12: a code that no longer works offers a new one', async () => {
    server.use(http.post('*/auth/reset-password', () => HttpResponse.json({ success: false })));
    const { user } = await renderResetPassword();
    expect(screen.queryByRole('button', { name: 'Get a new code' })).not.toBeOnTheScreen();

    await user.type(screen.getByLabelText('New password'), 'new-horse-22');
    await user.type(screen.getByLabelText('Confirm new password'), 'new-horse-22');
    await user.press(screen.getByRole('button', { name: 'Save password' }));

    expect(
      await screen.findByText('This code no longer works. Ask for a new one.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Get a new code' }));
    expect(mockNavigation.popTo).toHaveBeenCalledWith('ForgotPassword');
  });
});
