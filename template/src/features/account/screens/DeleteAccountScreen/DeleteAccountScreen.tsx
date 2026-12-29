import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Dialog, FormError, FormTextField, Header, Screen, Text } from '@shared/components';

import { styles } from './styles';
import { useDeleteAccountScreen } from './useDeleteAccountScreen';

export function DeleteAccountScreen() {
  const { t } = useTranslation('account');
  const vm = useDeleteAccountScreen();

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={
        <Header
          title={t('deleteAccount.title')}
          onBack={vm.onBack}
          testID="delete-account.header"
        />
      }
      footer={{
        main: (
          <Button
            variant="danger"
            title={t('deleteAccount.submit')}
            fullWidth
            onPress={vm.onSubmit}
            testID="delete-account.submit-button"
          />
        ),
      }}
      testID="delete-account-screen"
    >
      <View style={styles.body}>
        <Text>{t('deleteAccount.warning')}</Text>
        <Text color="textSecondary">{t('deleteAccount.explanation')}</Text>
        <FormTextField
          control={vm.control}
          name="password"
          label={t('deleteAccount.password')}
          secureTextEntry
          autoComplete="current-password"
          returnKeyType="done"
          onSubmitEditing={vm.onSubmit}
          testID="delete-account.password-input"
        />
        <FormError message={vm.errorMessage} testID="delete-account.error" />
      </View>
      <Dialog
        visible={vm.isAsking}
        title={t('deleteAccount.dialogTitle')}
        message={t('deleteAccount.dialogMessage')}
        confirmLabel={t('deleteAccount.confirm')}
        destructive
        loading={vm.isPending}
        onConfirm={vm.onConfirm}
        onCancel={vm.onCancel}
        testID="delete-account.dialog"
      />
    </Screen>
  );
}
