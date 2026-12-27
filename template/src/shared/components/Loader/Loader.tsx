import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { LottieAnimation } from '@shared/components/LottieAnimation';
import { Text } from '@shared/components/Text';

import { styles } from './styles';
import type { LoaderProps } from './types';

const BRAND_SIZE = { sm: 24, lg: 48 } as const;

/** Claims every touch so nothing underneath the overlay reacts. */
const blockTouches = () => true;

/**
 * Activity indicator, or the bars of the logo, with an optional caption, announced as a busy progress bar. The `overlay`
 * variant covers its parent and blocks interaction while work is in progress.
 */
export function Loader({
  size = 'lg',
  indicator = 'spinner',
  color = 'primary',
  label,
  variant = 'inline',
  testID,
}: LoaderProps) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  styles.useVariants({ variant });
  const isReducedMotion = useReducedMotion();
  const isOverlay = variant === 'overlay';

  const content = (
    <>
      {indicator === 'brand' && !isReducedMotion ? (
        <LottieAnimation
          name="loader"
          size={BRAND_SIZE[size]}
          color={color}
          loop
          testID={testID ? `${testID}.brand` : undefined}
        />
      ) : (
        <ActivityIndicator
          testID={testID ? `${testID}.spinner` : undefined}
          size={size === 'sm' ? 'small' : 'large'}
          color={theme.colors[color]}
        />
      )}
      {label !== undefined && (
        <Text
          testID={testID ? `${testID}.label` : undefined}
          variant="bodySmall"
          color="textSecondary"
          importantForAccessibility="no"
        >
          {label}
        </Text>
      )}
    </>
  );

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('loader.label')}
      accessibilityState={{ busy: true }}
      accessibilityViewIsModal={isOverlay}
      onStartShouldSetResponder={isOverlay ? blockTouches : undefined}
      testID={testID}
      style={styles.root}
    >
      {isOverlay ? <View style={styles.panel}>{content}</View> : content}
    </View>
  );
}
