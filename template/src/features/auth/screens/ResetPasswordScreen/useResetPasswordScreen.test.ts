import { act, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { forgotPassword } from '@features/auth/api/auth.api';
import { toast } from '@services/toast/toast';
import { fillFields } from '@test-utils/form';
import { server } from '@test-utils/msw/server';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';
import { mockUser } from '@test-utils/seed';

import { useResetPasswordScreen } from './useResetPasswordScreen';

type ResetPasswordRoute = Parameters<typeof useResetPasswordScreen>[0];

const mockNavigation = { goBack: jest.fn(), popTo: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const EMAIL = mockUser.email;
const CHOSEN = 'new-horse-22';
const route = {
  key: 'ResetPassword',
  name: 'ResetPassword',
  params: { email: EMAIL, code: '123456' },
} as ResetPasswordRoute;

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

async function submitWith(password: string, confirmPassword = password) {
  const view = await renderHookWithProviders(() => useResetPasswordScreen(route));
  await fillFields(view.result.current.control, { password, confirmPassword });
  await act(() => {
    view.result.current.onSubmit();
    return Promise.resolve();
  });
  return view;
}

describe('useResetPasswordScreen', () => {
  test('sends the email and the code of the code screen with the new password', async () => {
    const sent = jest.fn();
    server.use(
      http.post('*/auth/reset-password', async ({ request }) => {
        sent(await request.json());
        return HttpResponse.json({ success: true });
      }),
    );
    await submitWith(CHOSEN);

    await waitFor(() => {
      expect(sent).toHaveBeenCalledWith({
        email: EMAIL,
        code: '123456',
        password: CHOSEN,
      });
    });
  });

  test('AC-11: a new password shows a toast and resets the stack to Login', async () => {
    await forgotPassword({ email: EMAIL });
    await submitWith(CHOSEN);

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith({
        type: 'success',
        title: 'Password changed. Sign in with the new one.',
      });
    });
    expect(mockNavigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: 'Login' }] });
  });

  test('AC-12: a code that no longer works says so and leads to a new one', async () => {
    server.use(http.post('*/auth/reset-password', () => HttpResponse.json({ success: false })));
    const { result } = await submitWith(CHOSEN);

    await waitFor(() => {
      expect(result.current.isCodeExpired).toBe(true);
    });
    expect(result.current.errorMessage).toBe('This code no longer works. Ask for a new one.');
    expect(toastSpy).not.toHaveBeenCalled();
    expect(mockNavigation.reset).not.toHaveBeenCalled();

    result.current.onNewCode();
    expect(mockNavigation.popTo).toHaveBeenCalledWith('ForgotPassword');
  });

  test('two different passwords send nothing', async () => {
    const requests = jest.fn(() => HttpResponse.json({ success: true }));
    server.use(http.post('*/auth/reset-password', requests));
    await submitWith(CHOSEN, 'new-horse-23');

    expect(requests).not.toHaveBeenCalled();
    expect(mockNavigation.reset).not.toHaveBeenCalled();
  });

  test('a server error maps to the generic message and keeps the code', async () => {
    server.use(
      http.post('*/auth/reset-password', () =>
        HttpResponse.json({ message: 'boom' }, { status: 500 }),
      ),
    );
    const { result } = await submitWith(CHOSEN);

    await waitFor(() => {
      expect(result.current.errorMessage).toBe(
        'Something went wrong on our side. Please try again later.',
      );
    });
    expect(result.current.isCodeExpired).toBe(false);
  });

  test('onBack is the navigation goBack', async () => {
    const { result } = await renderHookWithProviders(() => useResetPasswordScreen(route));

    result.current.onBack();

    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });
});
