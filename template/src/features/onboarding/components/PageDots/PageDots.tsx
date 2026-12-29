import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { MOTION_MS } from '@shared/constants/motion';

import { styles } from './styles';
import type { PageDotsProps } from './types';

// Reanimated drops it with Reduce Motion.
const GROW = LinearTransition.duration(MOTION_MS.base);

/** One dot for each page. That of the page on the screen is longer. */
export function PageDots({ pages, activeIndex, testID }: PageDotsProps) {
  const { t } = useTranslation('app');

  return (
    <View style={styles.dots}>
      {pages.map((page, index) => (
        <Animated.View
          key={page}
          layout={GROW}
          accessible
          accessibilityLabel={t('onboarding.pageLabel', {
            current: index + 1,
            total: pages.length,
          })}
          accessibilityState={{ selected: index === activeIndex }}
          style={[styles.dot, index === activeIndex && styles.active]}
          testID={testID ? `${testID}-${String(index)}` : undefined}
        />
      ))}
    </View>
  );
}
