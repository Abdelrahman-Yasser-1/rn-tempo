import { useTranslation } from 'react-i18next';

import { WhatsNewEntry } from '@features/whats-new'; // @tempo-feature:cms
import { Header, OfflineBanner, Screen } from '@shared/components';
import { ListGroup } from '@shared/components/ListGroup'; // @tempo-feature:samples
import { ListItem } from '@shared/components/ListItem'; // @tempo-feature:samples

import { styles } from './styles';
import { useHomeScreen } from './useHomeScreen';

export function HomeScreen() {
  const { t } = useTranslation('home');
  const vm = useHomeScreen();

  return (
    <Screen
      preset="scroll"
      largeTitle={vm.greeting}
      contentContainerStyle={styles.content}
      header={<Header title={t('title')} actions={vm.headerActions} testID="home.header" />}
      testID="home-screen"
    >
      <OfflineBanner testID="home.offline-banner" />
      {/* @tempo-feature:samples:start */}
      <ListGroup>
        <ListItem
          title={t('browseItems')}
          subtitle={t('browseItemsHint')}
          leading={{ type: 'icon', name: 'package', tone: 'green' }}
          showChevron
          accessibilityLabel={t('browseItems')}
          onPress={vm.onBrowseItems}
          testID="home.browse-items"
        />
      </ListGroup>
      {/* @tempo-feature:samples:end */}
      {/* @tempo-feature:cms:start */}
      <WhatsNewEntry />
      {/* @tempo-feature:cms:end */}
    </Screen>
  );
}
