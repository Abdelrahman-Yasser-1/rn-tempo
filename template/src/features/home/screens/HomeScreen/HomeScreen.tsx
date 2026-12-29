import { View } from 'react-native';

import { HeroCard } from '@features/home/components/HeroCard';
import { BestRatedItems } from '@features/items'; // @tempo-feature:samples
import { WhatsNewEntry } from '@features/whats-new'; // @tempo-feature:cms
import { Avatar, HeaderButton, OfflineBanner, Screen, Text } from '@shared/components';

import { styles } from './styles';
import { useHomeScreen } from './useHomeScreen';

export function HomeScreen() {
  const vm = useHomeScreen();

  return (
    <Screen preset="scroll" contentContainerStyle={styles.content} testID="home-screen">
      <View style={styles.header} testID="home.header">
        {/* The greeting beside it says the name. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Avatar source={vm.avatar} name={vm.fullName} />
        </View>
        <Text variant="h2" style={styles.greeting} testID="home.greeting">
          {vm.greeting}
        </Text>
        {vm.headerActions.map((action) => (
          <HeaderButton key={action.testID ?? action.accessibilityLabel} {...action} />
        ))}
      </View>
      <OfflineBanner testID="home.offline-banner" />
      <HeroCard {...vm.hero} />
      {/* @tempo-feature:cms:start */}
      <WhatsNewEntry />
      {/* @tempo-feature:cms:end */}
      {/* @tempo-feature:samples:start */}
      <BestRatedItems testID="home.best-rated" />
      {/* @tempo-feature:samples:end */}
    </Screen>
  );
}
