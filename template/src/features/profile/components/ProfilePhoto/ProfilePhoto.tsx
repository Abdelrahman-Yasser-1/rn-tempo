import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Avatar, Button, FileSourceSheet } from '@shared/components';

import { styles } from './styles';
import { useProfilePhoto } from './useProfilePhoto';

/** The photo of the signed-in user, with buttons to change and remove it. Saved right away. */
export function ProfilePhoto() {
  const { t } = useTranslation('profile');
  const vm = useProfilePhoto();

  return (
    <View style={styles.root}>
      <Avatar
        size="xl"
        source={vm.image}
        name={vm.fullName}
        accessibilityLabel={t('avatarLabel')}
        testID="edit-profile.avatar"
      />
      <View style={styles.actions}>
        <Button
          title={vm.image ? t('photo.change') : t('photo.add')}
          variant="ghost"
          size="sm"
          icon="camera"
          loading={vm.isBusy}
          onPress={vm.onOpen}
          testID="edit-profile.photo-button"
        />
        {vm.image ? (
          <Button
            title={t('photo.remove')}
            variant="ghost"
            size="sm"
            disabled={vm.isBusy}
            onPress={vm.onRemove}
            testID="edit-profile.remove-photo-button"
          />
        ) : null}
      </View>
      <FileSourceSheet
        visible={vm.isOpen}
        sources={vm.sources}
        title={t('photo.sheetTitle')}
        onSelect={vm.onSelect}
        onClose={vm.onClose}
        testID="edit-profile.photo-sheet"
      />
    </View>
  );
}
