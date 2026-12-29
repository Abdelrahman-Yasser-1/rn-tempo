import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, FormError, FormTextField, Header, Screen, Text } from '@shared/components';

import { styles } from './styles';
import { useChangePasswordScreen } from './useChangePasswordScreen';

export function ChangePasswordScreen() {
  const { t } = useTranslation('account');
  const vm = useChangePasswordScreen();

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={
        <Header
          title={t('changePassword.title')}
          onBack={vm.onBack}
          testID="change-password.header"
        />
      }
      footer={{
        main: (
          <Button
            title={t('changePassword.submit')}
            fullWidth
            loading={vm.isPending}
            onPress={vm.onSubmit}
            testID="change-password.submit-button"
          />
        ),
      }}
      testID="change-password-screen"
    >
      <View style={styles.body}>
        <Text color="textSecondary">{t('changePassword.explanation')}</Text>
        <FormTextField
          control={vm.control}
          name="currentPassword"
          label={t('changePassword.current')}
          secureTextEntry
          autoComplete="current-password"
          returnKeyType="next"
          testID="change-password.current-password-input"
        />
        <FormTextField
          control={vm.control}
          name="password"
          label={t('changePassword.password')}
          secureTextEntry
          autoComplete="new-password"
          returnKeyType="next"
          testID="change-password.password-input"
        />
        <FormTextField
          control={vm.control}
          name="confirmPassword"
          label={t('changePassword.confirmPassword')}
          secureTextEntry
          autoComplete="new-password"
          returnKeyType="done"
          onSubmitEditing={vm.onSubmit}
          testID="change-password.confirm-password-input"
        />
        <FormError message={vm.errorMessage} testID="change-password.error" />
      </View>
    </Screen>
  );
}
