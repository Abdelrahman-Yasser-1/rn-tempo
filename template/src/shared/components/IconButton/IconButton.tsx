import { ActivityIndicator } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import type { ButtonSize } from '@shared/components/Button';
import { Icon } from '@shared/components/Icon';
import { PressSurface } from '@shared/components/PressSurface';
import { HIT_SLOP } from '@shared/constants/touch';
import { getButtonContentColor } from '@theme/buttonVariants';

import { styles } from './styles';
import type { IconButtonProps } from './types';

const ICON_SIZE: Record<ButtonSize, number> = { sm: 18, md: 22, lg: 24 };

/** Round icon-only button. `accessibilityLabel` is mandatory since there is no visible text. */
export function IconButton({
  icon,
  variant = 'ghost',
  size = 'md',
  loading: isLoading = false,
  disabled: isDisabled = false,
  accessibilityState,
  testID,
  ...rest
}: IconButtonProps) {
  const { theme } = useUnistyles();
  const isInactive = isDisabled || isLoading;
  const state = { ...accessibilityState, disabled: isInactive, busy: isLoading };
  styles.useVariants({ variant, size });

  // Only a bare text is grey: a lone icon in grey looks switched off.
  const activeColor = getButtonContentColor(theme, variant === 'ghost' ? 'subtle' : variant);
  const contentColor = isDisabled ? theme.colors.textDisabled : activeColor;

  return (
    <PressSurface
      accessibilityRole="button"
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isInactive}
      style={[styles.container, isDisabled && styles.disabled]}
      rippleColor={contentColor}
    >
      {isLoading ? (
        <ActivityIndicator color={contentColor} />
      ) : (
        <Icon name={icon} size={ICON_SIZE[size]} tint={contentColor} />
      )}
    </PressSurface>
  );
}
