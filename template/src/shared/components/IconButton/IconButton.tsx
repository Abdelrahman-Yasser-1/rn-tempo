import { ActivityIndicator, Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import type { ButtonSize } from '@shared/components/Button';
import { Icon } from '@shared/components/Icon';
import { Ripple } from '@shared/components/Ripple';
import { HIT_SLOP } from '@shared/constants/touch';
import { usePressFeedback } from '@shared/hooks';
import { getButtonContentColor } from '@theme/buttonVariants';

import { styles } from './styles';
import type { IconButtonProps } from './types';

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 20, lg: 24 };

/** Round icon-only button. `accessibilityLabel` is mandatory since there is no visible text. */
export function IconButton({
  icon,
  variant = 'ghost',
  size = 'md',
  loading: isLoading = false,
  disabled: isDisabled = false,
  accessibilityState,
  onPressIn,
  onPressOut,
  testID,
  ...rest
}: IconButtonProps) {
  const { theme } = useUnistyles();
  const { animatedStyle, handlers, press } = usePressFeedback();
  const isInactive = isDisabled || isLoading;
  const state = { ...accessibilityState, disabled: isInactive, busy: isLoading };
  styles.useVariants({ variant, size });

  const contentColor = isDisabled
    ? theme.colors.textDisabled
    : getButtonContentColor(theme, variant);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isInactive}
      onPressIn={(event) => {
        handlers.onPressIn(event);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        handlers.onPressOut();
        onPressOut?.(event);
      }}
    >
      <Animated.View style={[styles.container, isDisabled && styles.disabled, animatedStyle]}>
        <Ripple press={press} color={contentColor} />
        {isLoading ? (
          <ActivityIndicator color={contentColor} />
        ) : (
          <Icon name={icon} size={ICON_SIZE[size]} tint={contentColor} />
        )}
      </Animated.View>
    </Pressable>
  );
}
