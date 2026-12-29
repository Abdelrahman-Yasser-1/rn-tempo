import { useTranslation } from 'react-i18next';

import { AuthLayout } from '@features/auth/components/AuthLayout';
import { Button, FormError, FormTextField } from '@shared/components';

import { useForgotPasswordScreen } from './useForgotPasswordScreen';

export function ForgotPasswordScreen() {
  const { t } = useTranslation('auth');
  const vm = useForgotPasswordScreen();

  return (
    <AuthLayout
      onBack={vm.onBack}
      title={t('forgotPassword.title')}
      subtitle={t('forgotPassword.subtitle')}
      action={
        <Button
          title={t('forgotPassword.submit')}
          fullWidth
          loading={vm.isPending}
          onPress={vm.onSubmit}
          testID="forgot-password.submit-button"
        />
      }
      testID="forgot-password-screen"
    >
      <FormTextField
        control={vm.control}
        name="email"
        label={t('forgotPassword.email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="done"
        onSubmitEditing={vm.onSubmit}
        testID="forgot-password.email-input"
      />
      <FormError message={vm.errorMessage} testID="forgot-password.error" />
    </AuthLayout>
  );
}
