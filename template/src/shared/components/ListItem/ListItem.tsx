import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { ListItemContent } from '@shared/components/ListItemContent';
import { Ripple } from '@shared/components/Ripple';
import { HIT_SLOP } from '@shared/constants/touch';
import { usePressFeedback } from '@shared/hooks';

import { styles } from './styles';
import type { ListItemProps } from './types';

const CHEVRON = { type: 'chevron' } as const;

/** Row with a title, optional subtitle and leading/trailing content; pressable with `onPress`. */
export function ListItem({
  title,
  subtitle,
  meta,
  layout,
  leading,
  trailing,
  left,
  right,
  showChevron: shouldShowChevron = false,
  showDivider: shouldShowDivider = false,
  disabled: isDisabled = false,
  accessibilityLabel,
  accessibilityState,
  onPress,
  onPressIn,
  onPressOut,
  testID,
  ...rest
}: ListItemProps) {
  const { theme } = useUnistyles();
  const { animatedStyle, handlers, press } = usePressFeedback();
  const state = { ...accessibilityState, disabled: isDisabled };
  styles.useVariants({ divider: shouldShowDivider });

  const content = (
    <ListItemContent
      title={title}
      subtitle={subtitle}
      meta={meta}
      layout={layout}
      leading={leading}
      trailing={trailing ?? (shouldShowChevron && onPress !== undefined ? CHEVRON : undefined)}
      left={left}
      right={right}
      partsTestID={testID}
    />
  );

  if (onPress === undefined) {
    return (
      <View testID={testID} style={styles.root}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)}
      accessibilityState={state}
      hitSlop={HIT_SLOP}
      {...rest}
      testID={testID}
      disabled={isDisabled}
      onPress={onPress}
      onPressIn={(event) => {
        handlers.onPressIn(event);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        handlers.onPressOut();
        onPressOut?.(event);
      }}
    >
      <Animated.View style={[styles.root, animatedStyle]}>
        <Ripple press={press} color={theme.colors.textPrimary} />
        {content}</Animated.View>
    </Pressable>
  );
}
