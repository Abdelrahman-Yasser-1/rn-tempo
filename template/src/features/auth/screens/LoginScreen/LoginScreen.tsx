import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthLayout } from '@features/auth/components/AuthLayout';
import { Button, FormError, FormTextField, Link } from '@shared/components';

import { styles } from './styles';
import { useLoginScreen } from './useLoginScreen';

export function LoginScreen() {
  const { t } = useTranslation('auth');
  const vm = useLoginScreen();

  return (
    <AuthLayout
      title={t('login.title')}
      subtitle={t('login.subtitle')}
      action={
        <Button
          title={t('login.submit')}
          fullWidth
          loading={vm.isPending}
          onPress={vm.onSubmit}
          testID="login.submit-button"
        />
      }
      moreActions={
        <Button
          variant="secondary"
          fullWidth
          title={t('login.createAccount')}
          onPress={vm.onRegister}
          testID="login.register-link"
        />
      }
      testID="login-screen"
    >
      <FormTextField
        control={vm.control}
        name="username"
        label={t('login.username')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        returnKeyType="next"
        testID="login.username-input"
      />
      <FormTextField
        control={vm.control}
        name="password"
        label={t('login.password')}
        secureTextEntry
        autoComplete="current-password"
        returnKeyType="done"
        onSubmitEditing={vm.onSubmit}
        testID="login.password-input"
      />
      <View style={styles.forgot}>
        <Link
          variant="plain"
          color="textSecondary"
          onPress={vm.onForgotPassword}
          testID="login.forgot-password-link"
        >
          {t('login.forgotPassword')}
        </Link>
      </View>
      <FormError message={vm.errorMessage} testID="login.error" />
    </AuthLayout>
  );
}
