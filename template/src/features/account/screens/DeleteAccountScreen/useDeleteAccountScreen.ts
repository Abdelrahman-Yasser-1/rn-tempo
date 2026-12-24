import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useDeleteAccountMutation } from '@features/account/api/mutations';
import { DeleteAccountSchema, type DeleteAccount } from '@features/account/api/schemas';
import type { SettingsStackParamList } from '@navigation/types';
import { getErrorMessageKey, isFieldRefused } from '@services/http/errors';

/** Logic of the delete-account screen: the password first, then the question, then the request. */
export function useDeleteAccountScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'DeleteAccount'>>();
  const { t } = useTranslation('errors');
  const deleteAccount = useDeleteAccountMutation();
  const [isAsking, setIsAsking] = useState(false);
  const { control, handleSubmit, setError } = useForm<DeleteAccount>({
    resolver: zodResolver(DeleteAccountSchema),
    defaultValues: { password: '' },
  });

  const ask = handleSubmit(() => {
    setIsAsking(true);
  });

  const confirm = handleSubmit((values) => {
    deleteAccount.mutate(values, {
      onError: (error) => {
        if (isFieldRefused(error, 'password')) {
          setError('password', { message: 'password.wrong' });
        }
      },
      onSettled: () => {
        setIsAsking(false);
      },
    });
  });

  const onSubmit = () => {
    void ask();
  };

  const onConfirm = () => {
    void confirm();
  };

  const onCancel = () => {
    setIsAsking(false);
  };

  const requestError: unknown = deleteAccount.error;
  const errorMessage =
    requestError === null || isFieldRefused(requestError, 'password')
      ? undefined
      : t(getErrorMessageKey(requestError));

  return {
    control,
    errorMessage,
    isAsking,
    isPending: deleteAccount.isPending,
    onSubmit,
    onConfirm,
    onCancel,
    onBack: navigation.goBack,
  };
}
