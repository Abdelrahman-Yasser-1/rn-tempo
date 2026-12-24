import { act, renderHook, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { authKeys } from '@features/auth/api/keys';
import { useAuthStore } from '@features/auth/store/auth.store';
import { queryClient } from '@services/http/queryClient';
import { logger } from '@services/logger/logger';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { createUser } from '@test-utils/factories/user';
import { server } from '@test-utils/msw/server';

import { useLogout } from './useLogout';

const user = createUser({ firstName: 'Emily' });
const tokens = { accessToken: 'access-token', refreshToken: 'refresh-token' };

beforeEach(async () => {
  await tokenStore.clear();
  queryClient.clear();
  useAuthStore.setState({ status: 'signedIn', user, pendingLink: null });
  await useAuthStore.getState().signIn(tokens, user);
});

afterEach(() => {
  queryClient.clear();
});

describe('useLogout', () => {
  test('AC-5: logging out clears the tokens and the query cache and signs the user out', async () => {
    queryClient.setQueryData(authKeys.me(), user);
    const { result } = await renderHook(() => useLogout());

    await act(async () => {
      await result.current();
    });

    await waitFor(() => {
      expect(useAuthStore.getState().status).toBe('signedOut');
    });
    expect(tokenStore.hasTokens()).toBe(false);
    expect(queryClient.getQueryData(authKeys.me())).toBeUndefined();
    expect(useAuthStore.getState().user).toBeNull();
  });

  test('AC-13: tells the server which session ended, after the app let go of it', async () => {
    const received = jest.fn();
    server.use(
      http.post('*/auth/logout', async ({ request }) => {
        received({
          authorization: request.headers.get('authorization'),
          body: await request.json(),
          status: useAuthStore.getState().status,
        });
        return HttpResponse.json({ success: true });
      }),
    );
    const { result } = await renderHook(() => useLogout());

    await act(async () => {
      await result.current();
    });

    await waitFor(() => {
      expect(received).toHaveBeenCalledWith({
        authorization: 'Bearer access-token',
        body: { refreshToken: 'refresh-token' },
        status: 'signedOut',
      });
    });
  });

  test('AC-13: the person does not wait for the answer of the server', async () => {
    let answer: (() => void) | undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const finished = jest.fn();
    server.use(
      http.post('*/auth/logout', async () => {
        await answered;
        finished();
        return HttpResponse.json({ success: true });
      }),
    );
    const { result } = await renderHook(() => useLogout());

    await act(async () => {
      await result.current();
    });

    expect(useAuthStore.getState().status).toBe('signedOut');
    expect(tokenStore.hasTokens()).toBe(false);
    expect(finished).not.toHaveBeenCalled();

    answer?.();
    await waitFor(() => {
      expect(finished).toHaveBeenCalledTimes(1);
    });
  });

  test('AC-13: a refusal of the server is logged and changes nothing', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(jest.fn());
    server.use(http.post('*/auth/logout', () => HttpResponse.json({}, { status: 503 })));
    const { result } = await renderHook(() => useLogout());

    await act(async () => {
      await result.current();
    });

    await waitFor(() => {
      expect(warn).toHaveBeenCalledWith(
        'The server did not end the session',
        expect.objectContaining({ status: 503 }),
      );
    });
    expect(useAuthStore.getState().status).toBe('signedOut');
    warn.mockRestore();
  });

  test('without a session there is nothing to tell the server', async () => {
    const requests = jest.fn(() => HttpResponse.json({ success: true }));
    server.use(http.post('*/auth/logout', requests));
    await tokenStore.clear();
    const { result } = await renderHook(() => useLogout());

    await act(async () => {
      await result.current();
    });

    expect(requests).not.toHaveBeenCalled();
  });

  test('returns a stable function across re-renders', async () => {
    const { result, rerender } = await renderHook(() => useLogout());
    const first = result.current;

    await rerender(undefined);

    expect(result.current).toBe(first);
  });
});
