import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Text } from '@shared/components';
import { usePop } from '@shared/hooks';

import { styles } from './styles';
import type { SlideViewProps } from './types';

/** One page of the walkthrough, as wide as the screen. */
export function SlideView({ slide, isActive, testID }: SlideViewProps) {
  const { t } = useTranslation('app');
  const { width } = useWindowDimensions();
  const popStyle = usePop(isActive);

  return (
    <View style={styles.slide(width)} testID={testID}>
      <Animated.View style={[styles.iconCircle, popStyle]}>
        <Icon name={slide.icon} size={72} color="primary" />
      </Animated.View>
      <Text variant="h1" align="center" accessibilityRole="header">
        {t(slide.titleKey)}
      </Text>
      <Text color="textSecondary" align="center">
        {t(slide.bodyKey)}
      </Text>
    </View>
  );
}
