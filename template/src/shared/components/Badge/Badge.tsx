import Animated from 'react-native-reanimated';

import { Text } from '@shared/components/Text';
import { usePop } from '@shared/hooks/usePop';
import type { ColorTokens } from '@theme/tokens';

import { styles } from './styles';
import type { BadgeProps, BadgeVariant } from './types';

const CONTENT_COLOR: Record<BadgeVariant, keyof ColorTokens> = {
  neutral: 'onSurfaceVariant',
  primary: 'onPrimary',
  success: 'onSuccess',
  warning: 'onWarning',
  error: 'onError',
  info: 'onInfo',
};

/** Small status pill or counter. A counter pops when its number changes. */
export function Badge({
  label,
  count,
  max = 99,
  variant = 'neutral',
  size = 'md',
  accessibilityLabel,
  testID,
}: BadgeProps) {
  styles.useVariants({ variant, size });
  let content = label;
  if (count !== undefined) {
    content = count > max ? `${String(max)}+` : String(count);
  }

  const popStyle = usePop(count);

  return (
    <Animated.View
      accessible
      accessibilityLabel={accessibilityLabel ?? content}
      testID={testID}
      style={[styles.root, popStyle]}
    >
      <Text
        testID={testID ? `${testID}.label` : undefined}
        variant="caption"
        color={CONTENT_COLOR[variant]}
        importantForAccessibility="no"
      >
        {content}
      </Text>
    </Animated.View>
  );
}
