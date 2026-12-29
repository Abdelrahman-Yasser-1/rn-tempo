import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCurrentUser } from '@features/auth';
import { MissingProfile } from '@features/profile/components/MissingProfile';
import { ProfilePhoto } from '@features/profile/components/ProfilePhoto'; // @tempo-feature:file-picker
import { Button, FormTextField, Header, Screen } from '@shared/components';

import { styles } from './styles';
import { useEditProfileScreen } from './useEditProfileScreen';

/** The form takes its first values from the user, so it starts again when one arrives. */
export function EditProfileScreen() {
  const user = useCurrentUser();

  return <EditProfileForm key={user?.id} hasUser={user !== null} />;
}

function EditProfileForm({ hasUser }: Readonly<{ hasUser: boolean }>) {
  const { t } = useTranslation('profile');
  const vm = useEditProfileScreen();

  return (
    <Screen
      preset="scroll"
      keyboardAware
      contentContainerStyle={styles.content}
      header={<Header title={t('editTitle')} onBack={vm.onBack} testID="edit-profile.header" />}
      footer={
        hasUser
          ? {
              main: (
                <Button
                  title={t('save')}
                  fullWidth
                  loading={vm.isPending}
                  onPress={vm.onSubmit}
                  testID="edit-profile.save-button"
                />
              ),
            }
          : undefined
      }
      testID="edit-profile-screen"
    >
      {hasUser ? (
        <View style={styles.body}>
          {/* @tempo-feature:file-picker:start */}
          <ProfilePhoto />
          {/* @tempo-feature:file-picker:end */}
          <FormTextField
            control={vm.control}
            name="firstName"
            label={t('firstName')}
            autoComplete="given-name"
            returnKeyType="next"
            testID="edit-profile.first-name-input"
          />
          <FormTextField
            control={vm.control}
            name="lastName"
            label={t('lastName')}
            autoComplete="family-name"
            returnKeyType="next"
            testID="edit-profile.last-name-input"
          />
          <FormTextField
            control={vm.control}
            name="email"
            label={t('email')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="done"
            onSubmitEditing={vm.onSubmit}
            testID="edit-profile.email-input"
          />
        </View>
      ) : (
        <MissingProfile />
      )}
    </Screen>
  );
}
