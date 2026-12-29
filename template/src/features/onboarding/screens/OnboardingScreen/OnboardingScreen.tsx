import { useTranslation } from 'react-i18next';
import { FlatList, useWindowDimensions, View } from 'react-native';

import { PageDots } from '@features/onboarding/components/PageDots';
import { SlideView } from '@features/onboarding/components/SlideView';
import { SLIDES } from '@features/onboarding/constants';
import { Button, Screen } from '@shared/components';

import { styles } from './styles';
import { useOnboardingScreen } from './useOnboardingScreen';

const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 60 } as const;
const PAGES = SLIDES.map((slide) => slide.id);

export function OnboardingScreen() {
  const { t } = useTranslation('app');
  const { width } = useWindowDimensions();
  const { listRef, ...vm } = useOnboardingScreen();

  return (
    <Screen testID="onboarding-screen">
      <View style={styles.top}>
        <Button
          variant="ghost"
          title={t('onboarding.skip')}
          onPress={vm.onSkip}
          testID="onboarding.skip-button"
        />
      </View>
      <FlatList
        ref={listRef}
        style={styles.list}
        data={SLIDES}
        keyExtractor={(slide) => slide.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        viewabilityConfig={VIEWABILITY_CONFIG}
        onViewableItemsChanged={vm.onViewableChange}
        renderItem={({ item, index }) => (
          <SlideView
            slide={item}
            isActive={index === vm.activeIndex}
            testID={`onboarding.slide-${String(index)}`}
          />
        )}
      />
      <View style={styles.footer}>
        <PageDots pages={PAGES} activeIndex={vm.activeIndex} testID="onboarding.dot" />
        <Button
          fullWidth
          title={vm.isLast ? t('onboarding.getStarted') : t('onboarding.next')}
          onPress={vm.onNext}
          testID="onboarding.next-button"
        />
      </View>
    </Screen>
  );
}
