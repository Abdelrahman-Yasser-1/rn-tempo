import { waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { useAuthStore } from '@features/auth';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { server } from '@test-utils/msw/server';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';

import { useChangePasswordMutation, useDeleteAccountMutation } from './mutations';

test('AC-1: a late password change cannot restore tokens after sign-out', async () => {
  const { result } = await renderHookWithProviders(useChangePasswordMutation, {
    authenticated: true,
  });
  server.use(
    http.post(`${ENV.API_BASE_URL}/auth/change-password`, async () => {
      await useAuthStore.getState().signOut();
      return HttpResponse.json({ accessToken: 'late', refreshToken: 'late' });
    }),
  );
  result.current.mutate({ currentPassword: 'old', password: 'new', confirmPassword: 'new' });
  await waitFor(() => {
    expect(result.current.isSuccess).toBe(true);
  });
  expect(tokenStore.hasTokens()).toBe(false);
});

test('AC-1: deleting a previous account cannot sign out the next user', async () => {
  const { result } = await renderHookWithProviders(useDeleteAccountMutation, {
    authenticated: true,
  });
  const user = useAuthStore.getState().user;
  if (!user) {
    throw new Error('Expected a signed-in user');
  }
  server.use(
    http.post(`${ENV.API_BASE_URL}/auth/delete-account`, async () => {
      await useAuthStore.getState().signOut();
      await useAuthStore
        .getState()
        .signIn({ accessToken: 'next', refreshToken: 'next' }, { ...user, id: 2 });
      return HttpResponse.json({ success: true });
    }),
  );
  result.current.mutate({ password: 'old' });
  await waitFor(() => {
    expect(result.current.isSuccess).toBe(true);
  });
  expect(useAuthStore.getState().user?.id).toBe(2);
});
