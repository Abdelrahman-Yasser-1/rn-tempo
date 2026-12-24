import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ENV } from '@config/env';
import { AuthLayout } from '@features/auth/components/AuthLayout';
import { Button, FormError, FormTextField, Link, Text } from '@shared/components';

import { styles } from './styles';
import { useRegisterScreen } from './useRegisterScreen';

export function RegisterScreen() {
  const { t } = useTranslation('auth');
  const vm = useRegisterScreen();

  return (
    <AuthLayout
      headerTitle={t('header.register')}
      onBack={vm.onBack}
      title={t('register.title')}
      subtitle={t('register.subtitle')}
      footer={
        <View style={styles.legal}>
          <Text variant="bodySmall" color="textSecondary">
            {t('register.legalNote')}
          </Text>
          <View style={styles.links}>
            <Link href={ENV.TERMS_URL} testID="register.terms">
              {t('legal.terms', { ns: 'common' })}
            </Link>
            <Link href={ENV.PRIVACY_POLICY_URL} testID="register.privacy-policy">
              {t('legal.privacyPolicy', { ns: 'common' })}
            </Link>
          </View>
        </View>
      }
      testID="register-screen"
    >
      <FormTextField
        control={vm.control}
        name="firstName"
        label={t('register.firstName')}
        autoComplete="given-name"
        returnKeyType="next"
        testID="register.first-name-input"
      />
      <FormTextField
        control={vm.control}
        name="lastName"
        label={t('register.lastName')}
        autoComplete="family-name"
        returnKeyType="next"
        testID="register.last-name-input"
      />
      <FormTextField
        control={vm.control}
        name="username"
        label={t('register.username')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        returnKeyType="next"
        testID="register.username-input"
      />
      <FormTextField
        control={vm.control}
        name="email"
        label={t('register.email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="next"
        testID="register.email-input"
      />
      <FormTextField
        control={vm.control}
        name="password"
        label={t('register.password')}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="next"
        testID="register.password-input"
      />
      <FormTextField
        control={vm.control}
        name="confirmPassword"
        label={t('register.confirmPassword')}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={vm.onSubmit}
        testID="register.confirm-password-input"
      />
      <FormError message={vm.errorMessage} testID="register.error" />
      <Button
        title={t('register.submit')}
        fullWidth
        loading={vm.isPending}
        onPress={vm.onSubmit}
        testID="register.submit-button"
      />
    </AuthLayout>
  );
}
