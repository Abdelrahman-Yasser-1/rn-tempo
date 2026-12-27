import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { Ripple } from '@shared/components/Ripple';
import { usePressFeedback } from '@shared/hooks';

import type { PressSurfaceProps } from './types';

/**
 * A shape that can be pressed, and answers a finger the way of the phone: it gets smaller on an
 * iPhone, and has a ripple on Android. Buttons, cards, rows and chips are made of it.
 */
export function PressSurface({
  style,
  outerStyle,
  rippleColor,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: PressSurfaceProps) {
  const { theme } = useUnistyles();
  const { animatedStyle, handlers, press } = usePressFeedback();

  return (
    <Pressable
      {...rest}
      style={outerStyle}
      onPressIn={(event) => {
        handlers.onPressIn(event);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        handlers.onPressOut();
        onPressOut?.(event);
      }}
    >
      <Animated.View style={[style, animatedStyle]}>
        <Ripple press={press} color={rippleColor ?? theme.colors.textPrimary} />
        {children}
      </Animated.View>
    </Pressable>
  );
}
