import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useChangePasswordMutation } from '@features/account/api/mutations';
import { ChangePasswordSchema, type ChangePassword } from '@features/account/api/schemas';
import type { SettingsStackParamList } from '@navigation/types';
import { getErrorMessageKey, isFieldRefused } from '@services/http/errors';

/** Logic of the change-password screen: the form, and the wrong password at its own field. */
export function useChangePasswordScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SettingsStackParamList, 'ChangePassword'>>();
  const { t } = useTranslation('errors');
  const changePassword = useChangePasswordMutation();
  const { control, handleSubmit, setError } = useForm<ChangePassword>({
    resolver: zodResolver(ChangePasswordSchema),
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });

  const submit = handleSubmit((values) => {
    changePassword.mutate(values, {
      onSuccess: navigation.goBack,
      onError: (error) => {
        if (isFieldRefused(error, 'currentPassword')) {
          setError('currentPassword', { message: 'password.wrong' });
        }
      },
    });
  });

  const onSubmit = () => {
    void submit();
  };

  const requestError: unknown = changePassword.error;
  const errorMessage =
    requestError === null || isFieldRefused(requestError, 'currentPassword')
      ? undefined
      : t(getErrorMessageKey(requestError));

  return {
    control,
    errorMessage,
    isPending: changePassword.isPending,
    onSubmit,
    onBack: navigation.goBack,
  };
}
