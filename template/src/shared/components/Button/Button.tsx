import { ActivityIndicator, Platform, Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { Icon } from '@shared/components/Icon';
import { Ripple } from '@shared/components/Ripple';
import { Text } from '@shared/components/Text';
import { HIT_SLOP } from '@shared/constants/touch';
import { getButtonContentColor } from '@theme/buttonVariants';
import type { TypographyVariant } from '@theme/tokens';

import { styles } from './styles';
import type { ButtonProps, ButtonSize } from './types';
import { useButton } from './useButton';

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 20, lg: 24 };
const LABEL_VARIANT: Record<ButtonSize, TypographyVariant> = {
  sm: 'bodyStrong',
  md: 'button',
  lg: 'button',
};

/** Pressable button with variants, sizes, an icon, a loading state and animated press feedback. */
export function Button({
  title,
  tx,
  txOptions,
  variant = 'primary',
  size = 'md',
  loading: isLoading = false,
  disabled: isDisabled = false,
  icon,
  iconPosition = 'start',
  fullWidth: isFullWidth = false,
  accessibilityLabel,
  accessibilityState,
  onPressIn,
  onPressOut,
  testID,
  ...rest
}: ButtonProps) {
  const { theme } = useUnistyles();
  const { animatedStyle, press, isPressed, ...handlers } = useButton({ onPressIn, onPressOut });
  const isInactive = isDisabled || isLoading;
  const state = { ...accessibilityState, disabled: isInactive, busy: isLoading };
  styles.useVariants({ variant, size, fullWidth: isFullWidth });

  const contentColor = isDisabled
    ? theme.colors.textDisabled
    : getButtonContentColor(theme, variant);
  const isLink = variant === 'link';
  const isIconAtEnd = iconPosition === 'end';

  // The spinner takes the icon's place, or the start slot when there is no icon.
  const isSpinnerAtStart = isLoading && !isIconAtEnd;
  const isSpinnerAtEnd = isLoading && isIconAtEnd;
  const spinner = (
    <ActivityIndicator testID={testID ? `${testID}.spinner` : undefined} color={contentColor} />
  );
  const iconNode = icon ? <Icon name={icon} size={ICON_SIZE[size]} tint={contentColor} /> : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isInactive}
      onPressIn={handlers.onPressIn}
      onPressOut={handlers.onPressOut}
      style={styles.root}
    >
      <Animated.View
        style={[
          styles.container,
          // Android answers with the ripple alone.
          isPressed && !isInactive && Platform.OS !== 'android' && styles.pressed,
          isDisabled && styles.disabled,
          animatedStyle,
        ]}
      >
        {!isLink && <Ripple press={press} color={contentColor} />}
        {isSpinnerAtStart ? spinner : !isIconAtEnd && iconNode}
        <Text
          testID={testID ? `${testID}.label` : undefined}
          variant={LABEL_VARIANT[size]}
          style={[{ color: contentColor }, isLink && isPressed ? styles.pressedLabel : undefined]}
          tx={tx}
          txOptions={txOptions}
        >
          {title}
        </Text>
        {isSpinnerAtEnd ? spinner : isIconAtEnd && iconNode}
      </Animated.View>
    </Pressable>
  );
}
