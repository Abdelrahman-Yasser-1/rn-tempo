import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Avatar, Header, ListGroup, ListItem, Screen, Text } from '@shared/components';

import { styles } from './styles';
import { useProfileScreen } from './useProfileScreen';

export function ProfileScreen() {
  const { t } = useTranslation('profile');
  const { user, fullName, onEdit } = useProfileScreen();

  return (
    <Screen
      preset="scroll"
      largeTitle={t('title')}
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} testID="profile.header" />}
      testID="profile-screen"
    >
      <View style={styles.body}>
        <Avatar
          size="xl"
          source={user?.image ? { uri: user.image } : undefined}
          name={fullName}
          accessibilityLabel={t('avatarLabel')}
          testID="profile.avatar"
        />
        <Text variant="h2" align="center" testID="profile.name">
          {fullName}
        </Text>
      </View>
      <ListGroup>
        <ListItem
          title={t('email')}
          subtitle={user?.email}
          leading={{ type: 'icon', name: 'mail', tone: 'blue' }}
          testID="profile.email"
        />
        <ListItem
          title={t('edit')}
          leading={{ type: 'icon', name: 'user', tone: 'green' }}
          showChevron
          accessibilityRole="button"
          onPress={onEdit}
          testID="profile.edit-button"
        />
      </ListGroup>
    </Screen>
  );
}
