import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { WhatsNewEntry } from '@features/whats-new'; // @tempo-feature:cms
import { Header, OfflineBanner, Screen, Text } from '@shared/components';
import { Card } from '@shared/components/Card'; // @tempo-feature:samples

import { styles } from './styles';
import { useHomeScreen } from './useHomeScreen';

export function HomeScreen() {
  const { t } = useTranslation('home');
  const vm = useHomeScreen();

  return (
    <Screen
      preset="scroll"
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} actions={vm.headerActions} testID="home.header" />}
      testID="home-screen"
    >
      <OfflineBanner testID="home.offline-banner" />
      <View style={styles.body}>
        <Text variant="h1" accessibilityRole="header" testID="home.greeting">
          {vm.greeting}
        </Text>
        {/* @tempo-feature:samples:start */}
        <Card
          variant="outlined"
          accessibilityRole="button"
          accessibilityLabel={t('browseItems')}
          onPress={vm.onBrowseItems}
          testID="home.browse-items"
        >
          <Text variant="title">{t('browseItems')}</Text>
          <Text color="textSecondary">{t('browseItemsHint')}</Text>
        </Card>
        {/* @tempo-feature:samples:end */}
        {/* @tempo-feature:cms:start */}
        <WhatsNewEntry />
        {/* @tempo-feature:cms:end */}
      </View>
    </Screen>
  );
}
