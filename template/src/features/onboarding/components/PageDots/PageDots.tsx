import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { styles } from './styles';
import type { PageDotsProps } from './types';
import { usePageDots } from './usePageDots';

/** One dot for each page, and a pill that slides to the page on the screen. */
export function PageDots({ pages, activeIndex, testID }: PageDotsProps) {
  const { t } = useTranslation('app');
  const { pillStyle } = usePageDots(activeIndex);

  return (
    <View style={styles.dots}>
      {pages.map((page, index) => (
        <View
          key={page}
          accessible
          accessibilityLabel={t('onboarding.pageLabel', {
            current: index + 1,
            total: pages.length,
          })}
          accessibilityState={{ selected: index === activeIndex }}
          style={styles.page}
          testID={testID ? `${testID}-${String(index)}` : undefined}
        >
          <View style={styles.dot} />
        </View>
      ))}
      <Animated.View style={[styles.pill, pillStyle]} pointerEvents="none" />
    </View>
  );
}
