import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@features/auth';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { toast } from '@services/toast/toast';

import { changePassword, deleteAccount } from './account.api';

// Both do their work here and not in the screen, so it also happens when the person has left it.

export function useChangePasswordMutation() {
  const { t } = useTranslation('account');
  return useMutation({
    mutationFn: changePassword,
    onSuccess: async (tokens) => {
      await tokenStore.setTokens(tokens);
      toast.show({ type: 'success', title: t('changePassword.done') });
    },
  });
}

export function useDeleteAccountMutation() {
  const { t } = useTranslation('account');
  return useMutation({
    mutationFn: deleteAccount,
    onSuccess: async () => {
      // Not `useLogout`: the session ended with the account, so there is nothing to tell the server.
      await useAuthStore.getState().signOut();
      toast.show({ type: 'success', title: t('deleteAccount.done') });
    },
  });
}
