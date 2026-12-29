import { useQueryClient } from '@tanstack/react-query';
import type { RefObject } from 'react';

import { useAuthStore } from '@features/auth/store/auth.store';
import { useSingleMutation } from '@services/http/useSingleMutation';

import { forgotPassword, login, register, resendOtp, resetPassword, verifyOtp } from './auth.api';
import { authKeys } from './keys';

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useSingleMutation({
    mutationFn: login,
    onMutate: () => useAuthStore.getState().sessionVersion,
    onSuccess: async ({ accessToken, refreshToken, ...user }, _values, version) => {
      if (version !== useAuthStore.getState().sessionVersion) {
        return;
      }
      // Seed the cache first: signing in switches the navigator to screens that read it.
      queryClient.setQueryData(authKeys.me(), user);
      await useAuthStore.getState().signIn({ accessToken, refreshToken }, user);
    },
  });
}

export function useRegisterMutation() {
  return useSingleMutation({ mutationFn: register });
}

export function useForgotPasswordMutation() {
  return useSingleMutation({ mutationFn: forgotPassword });
}

export function useVerifyOtpMutation(lock: RefObject<boolean>) {
  return useSingleMutation({ mutationFn: verifyOtp }, lock);
}

export function useResendOtpMutation(lock: RefObject<boolean>) {
  return useSingleMutation({ mutationFn: resendOtp }, lock);
}

export function useResetPasswordMutation() {
  return useSingleMutation({ mutationFn: resetPassword });
}
