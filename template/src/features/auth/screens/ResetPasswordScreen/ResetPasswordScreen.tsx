import type { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { AuthLayout } from '@features/auth/components/AuthLayout';
import type { AuthStackParamList } from '@navigation/types';
import { Button, FormError, FormTextField } from '@shared/components';

import { useResetPasswordScreen } from './useResetPasswordScreen';

type ResetPasswordScreenProps = Readonly<{
  route: RouteProp<AuthStackParamList, 'ResetPassword'>;
}>;

export function ResetPasswordScreen({ route }: ResetPasswordScreenProps) {
  const { t } = useTranslation('auth');
  const vm = useResetPasswordScreen(route);

  return (
    <AuthLayout
      onBack={vm.onBack}
      title={t('resetPassword.title')}
      subtitle={t('resetPassword.subtitle')}
      action={
        <Button
          title={t('resetPassword.submit')}
          fullWidth
          loading={vm.isPending}
          onPress={vm.onSubmit}
          testID="reset-password.submit-button"
        />
      }
      moreActions={
        vm.isCodeExpired ? (
          <Button
            variant="secondary"
            fullWidth
            title={t('resetPassword.newCode')}
            onPress={vm.onNewCode}
            testID="reset-password.new-code-button"
          />
        ) : null
      }
      testID="reset-password-screen"
    >
      <FormTextField
        control={vm.control}
        name="password"
        label={t('resetPassword.password')}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="next"
        testID="reset-password.password-input"
      />
      <FormTextField
        control={vm.control}
        name="confirmPassword"
        label={t('resetPassword.confirmPassword')}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={vm.onSubmit}
        testID="reset-password.confirm-password-input"
      />
      <FormError message={vm.errorMessage} testID="reset-password.error" />
    </AuthLayout>
  );
}
