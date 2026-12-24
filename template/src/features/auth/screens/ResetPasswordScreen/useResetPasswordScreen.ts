import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useResetPasswordMutation } from '@features/auth/api/mutations';
import { NewPasswordSchema, type NewPassword } from '@features/auth/api/schemas';
import type { AuthStackParamList } from '@navigation/types';
import { getErrorMessageKey } from '@services/http/errors';
import { toast } from '@services/toast/toast';

type ResetPasswordRoute = RouteProp<AuthStackParamList, 'ResetPassword'>;

/** Logic of the reset-password screen: saves a new password with the code of the code screen. */
export function useResetPasswordScreen(route: ResetPasswordRoute) {
  const navigation =
    useNavigation<NativeStackNavigationProp<AuthStackParamList, 'ResetPassword'>>();
  const { t } = useTranslation('auth');
  const { email, code } = route.params;
  const resetPassword = useResetPasswordMutation();
  const { control, handleSubmit } = useForm<NewPassword>({
    resolver: zodResolver(NewPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const submit = handleSubmit(({ password }) => {
    resetPassword.mutate(
      { email, code, password },
      {
        onSuccess: (result) => {
          if (result.success) {
            toast.show({ type: 'success', title: t('resetPassword.doneTitle') });
            navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
          }
        },
      },
    );
  });

  const onSubmit = () => {
    void submit();
  };

  const onNewCode = () => {
    navigation.popTo('ForgotPassword');
  };

  // The code was right on the code screen, so a refusal here means it ran out or was used meanwhile.
  const isCodeExpired = resetPassword.data?.success === false;
  const requestError: unknown = resetPassword.error;
  let errorMessage: string | undefined;
  if (isCodeExpired) {
    errorMessage = t('resetPassword.expired');
  } else if (requestError !== null) {
    errorMessage = t(getErrorMessageKey(requestError), { ns: 'errors' });
  }

  return {
    control,
    errorMessage,
    isCodeExpired,
    isPending: resetPassword.isPending,
    onSubmit,
    onNewCode,
    onBack: navigation.goBack,
  };
}
