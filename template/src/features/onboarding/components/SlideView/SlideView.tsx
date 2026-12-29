import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';

import { CardFan } from '@features/onboarding/components/CardFan';
import { Text } from '@shared/components';

import { styles } from './styles';
import type { SlideViewProps } from './types';

/** One page of the walkthrough, as wide as the screen: a drawing, and the text below it. */
export function SlideView({ slide, isActive, testID }: SlideViewProps) {
  const { t } = useTranslation('app');
  const { width } = useWindowDimensions();

  return (
    <View style={styles.slide(width)} testID={testID}>
      <CardFan faces={slide.fan} isOpen={isActive} />
      <View style={styles.texts}>
        <Text variant="display" accessibilityRole="header">
          {t(slide.titleKey)}
        </Text>
        <Text color="textSecondary">{t(slide.bodyKey)}</Text>
      </View>
    </View>
  );
}
