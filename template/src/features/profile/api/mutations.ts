import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { authKeys, useAuthStore, type User } from '@features/auth';
import { getErrorMessageKey } from '@services/http/errors';
import { useSingleMutation } from '@services/http/useSingleMutation';
import { toast } from '@services/toast/toast';

import { updateProfile } from './profile.api';
import { setPhoto } from './profile.api'; // @tempo-feature:file-picker
import type { UpdateProfile } from './schemas';

type UpdateContext = Readonly<{ sessionVersion: number; previous: User | undefined }>;

/** Edits the signed-in user's profile with an optimistic cache update and rollback on failure. */
export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useSingleMutation<User, unknown, UpdateProfile, UpdateContext>({
    mutationFn: (values) => {
      const user = useAuthStore.getState().user;
      if (user === null) {
        throw new Error('Cannot update the profile while signed out');
      }
      return updateProfile(user.id, values);
    },
    onMutate: async (values) => {
      const { sessionVersion } = useAuthStore.getState();
      await queryClient.cancelQueries({ queryKey: authKeys.me() });
      if (sessionVersion !== useAuthStore.getState().sessionVersion) {
        throw new Error('Profile session ended');
      }
      const previous =
        queryClient.getQueryData<User>(authKeys.me()) ?? useAuthStore.getState().user ?? undefined;
      queryClient.setQueryData<User>(authKeys.me(), (old) => (old ? { ...old, ...values } : old));
      if (previous) {
        useAuthStore.getState().setUser({ ...previous, ...values });
      }
      return { previous, sessionVersion };
    },
    onError: (error, _values, context) => {
      if (context?.sessionVersion !== useAuthStore.getState().sessionVersion) {
        return;
      }
      if (context.previous) {
        queryClient.setQueryData(authKeys.me(), context.previous);
        useAuthStore.getState().setUser(context.previous);
      }
      toast.show({ type: 'error', title: t(getErrorMessageKey(error), { ns: 'errors' }) });
    },
    onSuccess: (user, _values, context) => {
      if (context.sessionVersion !== useAuthStore.getState().sessionVersion) {
        return;
      }
      queryClient.setQueryData(authKeys.me(), user);
      useAuthStore.getState().setUser(user);
    },
    // Nothing to load again: the answer is the saved user.
  });
}
// @tempo-feature:file-picker:start

/** Sets the photo of the signed-in user, or removes it with `null`. */
export function useSetPhotoMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation('errors');

  return useSingleMutation({
    mutationFn: setPhoto,
    onMutate: () => ({ sessionVersion: useAuthStore.getState().sessionVersion }),
    onSuccess: (user, _values, context) => {
      if (context.sessionVersion !== useAuthStore.getState().sessionVersion) {
        return;
      }
      queryClient.setQueryData(authKeys.me(), user);
      useAuthStore.getState().setUser(user);
    },
    onError: (error, _values, context) => {
      if (context?.sessionVersion !== useAuthStore.getState().sessionVersion) {
        return;
      }
      toast.show({ type: 'error', title: t(getErrorMessageKey(error)) });
    },
  });
}
// @tempo-feature:file-picker:end
