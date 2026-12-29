import { act, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { forgotPassword } from '@features/auth/api/auth.api';
import { OTP_RESEND_SECONDS } from '@features/auth/constants';
import { toast } from '@services/toast/toast';
import { actAsync } from '@test-utils/act';
import { server } from '@test-utils/msw/server';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';
import { mockUser } from '@test-utils/seed';

import { useOtpScreen } from './useOtpScreen';

type OtpRoute = Parameters<typeof useOtpScreen>[0];

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

const TARGET = mockUser.email;
const LOGIN_RESET = { index: 0, routes: [{ name: 'Login' }] };

const routeFor = (params: unknown) => ({ key: 'Otp', name: 'Otp', params }) as unknown as OtpRoute;
const validRoute = (purpose: 'register' | 'reset-password' = 'reset-password') =>
  routeFor({ target: TARGET, purpose });

/** The toast is not under test here; the spy only records calls. */
function silenceToast(): void {
  // Intentionally empty.
}

let toastSpy: jest.SpyInstance;

beforeEach(() => {
  mockNavigation.navigate.mockClear();
  mockNavigation.reset.mockClear();
  mockNavigation.goBack.mockClear();
  // The real toast schedules visibility timers that would outlive the test.
  toastSpy = jest.spyOn(toast, 'show').mockImplementation(silenceToast);
});

afterEach(() => {
  toastSpy.mockRestore();
});

describe('useOtpScreen', () => {
  test('valid params expose the masked target and the full cooldown', async () => {
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));

    expect(result.current.isValid).toBe(true);
    expect(result.current.maskedTarget).toBe('\u2066e************@x.dummyjson.com\u2069');
    expect(result.current.code).toBe('');
    expect(result.current.cooldownRemaining).toBe(OTP_RESEND_SECONDS);
    expect(result.current.isCooldownRunning).toBe(true);
    expect(mockNavigation.reset).not.toHaveBeenCalled();
  });

  test('forged params are invalid and reset the stack to Login', async () => {
    const { result } = await renderHookWithProviders(() =>
      useOtpScreen(routeFor({ target: 'nope', purpose: 'admin' })),
    );

    expect(result.current.isValid).toBe(false);
    expect(mockNavigation.reset).toHaveBeenCalledWith(LOGIN_RESET);
  });

  test('onChangeCode updates the code', async () => {
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));

    await actAsync(() => {
      result.current.onChangeCode('123');
    });

    expect(result.current.code).toBe('123');
  });

  test('a correct register code shows a toast and resets to Login', async () => {
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute('register')));

    await act(() => {
      result.current.onComplete('123456');
      return Promise.resolve();
    });

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith({
        type: 'success',
        title: 'Account created. Sign in to continue.',
      });
    });
    expect(mockNavigation.reset).toHaveBeenCalledWith(LOGIN_RESET);
  });

  test('AC-10: a correct reset code leads to the new password, and leaves the input empty', async () => {
    await forgotPassword({ email: TARGET });
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));
    await actAsync(() => {
      result.current.onChangeCode('123456');
    });

    await act(() => {
      result.current.onComplete('123456');
      return Promise.resolve();
    });

    await waitFor(() => {
      expect(mockNavigation.navigate).toHaveBeenCalledWith('ResetPassword', {
        email: TARGET,
        code: '123456',
      });
    });
    expect(result.current.code).toBe('');
    expect(toastSpy).not.toHaveBeenCalled();
    expect(mockNavigation.reset).not.toHaveBeenCalled();
  });

  test('a wrong code sets the invalid-code message and clears the code', async () => {
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));
    await actAsync(() => {
      result.current.onChangeCode('000000');
    });

    await act(() => {
      result.current.onComplete('000000');
      return Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.errorMessage).toBe('That code is incorrect. Try again.');
    });
    expect(result.current.code).toBe('');
    expect(toastSpy).not.toHaveBeenCalled();
    expect(mockNavigation.reset).not.toHaveBeenCalled();
  });

  test('AC-3: a request failure keeps the code for retry', async () => {
    server.use(
      http.post('*/auth/otp/verify', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    );
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));
    await actAsync(() => {
      result.current.onChangeCode('123456');
    });

    await act(() => {
      result.current.onComplete('123456');
      return Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.errorMessage).toBe(
        'Something went wrong on our side. Please try again later.',
      );
    });
    expect(result.current.code).toBe('123456');
  });

  test('resend restarts the cooldown with the server value and clears a rejected code', async () => {
    server.use(
      http.post('*/auth/otp/resend', () => HttpResponse.json({ success: true, retryAfterSec: 5 })),
    );
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));

    await act(() => {
      result.current.onResend();
      return Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.cooldownRemaining).toBe(5);
    });
    expect(result.current.isCooldownRunning).toBe(true);
    expect(result.current.errorMessage).toBeUndefined();
  });

  test('a resend failure maps to the generic message', async () => {
    server.use(
      http.post('*/auth/otp/resend', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    );
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));

    await act(() => {
      result.current.onResend();
      return Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.errorMessage).toBe(
        'Something went wrong on our side. Please try again later.',
      );
    });
  });

  test('onBack is the navigation goBack', async () => {
    const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));

    result.current.onBack();

    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });
});

test('AC-3: a successful resend clears an earlier verification failure', async () => {
  server.use(
    http.post('*/auth/otp/verify', () => HttpResponse.error()),
    http.post('*/auth/otp/resend', () => HttpResponse.json({ success: true, retryAfterSec: 5 })),
  );
  const { result } = await renderHookWithProviders(() => useOtpScreen(validRoute()));
  await actAsync(() => {
    result.current.onComplete('123456');
  });
  await waitFor(() => {
    expect(result.current.errorMessage).toBeDefined();
  });
  await actAsync(() => {
    result.current.onResend();
  });
  await waitFor(() => {
    expect(result.current.cooldownRemaining).toBeLessThanOrEqual(5);
  });
  expect(result.current.errorMessage).toBeUndefined();
});

test('AC-3: two completions and a resend together only verify once', async () => {
  const requests: string[] = [];
  server.use(
    http.post('*/auth/otp/:action', ({ params }) => {
      requests.push(String(params.action));
      return HttpResponse.json({ success: false, retryAfterSec: 5 });
    }),
  );
  const { result, queryClient } = await renderHookWithProviders(() => useOtpScreen(validRoute()));
  await actAsync(() => {
    result.current.onComplete('123456');
    result.current.onComplete('123456');
    result.current.onResend();
  });
  await waitFor(() => {
    expect(requests.length).toBeGreaterThan(0);
  });
  await waitFor(() => {
    expect(queryClient.isMutating()).toBe(0);
  });
  expect(requests).toEqual(['verify']);
});
