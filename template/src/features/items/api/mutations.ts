import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@features/auth';
import { getErrorMessageKey, normalizeError } from '@services/http/errors';
import { useSingleMutation } from '@services/http/useSingleMutation';
import { toast } from '@services/toast/toast';

import { createItem, deleteItem, updateItem } from './items.api';
import { itemKeys } from './keys';

/** Loads the list and its categories again: an item can be the first or the last one of its category. */
async function refreshLists(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: itemKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: itemKeys.categories() }),
  ]);
}

function useErrorToast() {
  const { t } = useTranslation('errors');
  return (error: unknown) => {
    toast.show({ type: 'error', title: t(getErrorMessageKey(error)) });
  };
}

/** Says what went wrong. An item that is already gone also leaves the list. */
function useChangeError() {
  const queryClient = useQueryClient();
  const showError = useErrorToast();
  return (error: unknown, _values: unknown, version: number | undefined) => {
    if (version !== useAuthStore.getState().sessionVersion) {
      return;
    }
    showError(error);
    if (normalizeError(error).status === 404) {
      void refreshLists(queryClient);
    }
  };
}

export function useCreateItemMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation('items');

  return useSingleMutation({
    onMutate: () => useAuthStore.getState().sessionVersion,
    mutationFn: createItem,
    onSuccess: async (_data, _values, version) => {
      if (version !== useAuthStore.getState().sessionVersion) {
        return;
      }
      toast.show({ type: 'success', title: t('create.success') });
      await refreshLists(queryClient);
    },
    onError: useErrorToast(),
  });
}

/** Changes an item. The details show the answer right away, the list loads again. */
export function useUpdateItemMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation('items');

  return useSingleMutation({
    onMutate: () => useAuthStore.getState().sessionVersion,
    mutationFn: updateItem,
    onSuccess: (item, _values, version) => {
      if (version !== useAuthStore.getState().sessionVersion) {
        return;
      }
      queryClient.setQueryData(itemKeys.detail(item.id), item);
      toast.show({ type: 'success', title: t('edit.success') });
      void refreshLists(queryClient);
    },
    onError: useChangeError(),
  });
}

/** Deletes an item. Its details stay in the cache, because their screen still shows while it closes. */
export function useDeleteItemMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation('items');

  return useSingleMutation({
    onMutate: () => useAuthStore.getState().sessionVersion,
    mutationFn: deleteItem,
    onSuccess: async (item, _values, version) => {
      if (version !== useAuthStore.getState().sessionVersion) {
        return;
      }
      toast.show({ type: 'success', title: t('delete.success') });
      void refreshLists(queryClient);
      await queryClient.invalidateQueries({
        queryKey: itemKeys.detail(item.id),
        refetchType: 'none',
      });
    },
    onError: useChangeError(),
  });
}
