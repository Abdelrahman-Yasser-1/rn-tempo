import { useCallback } from 'react';
import { Platform, type GestureResponderEvent } from 'react-native';
import {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { MOTION_MS } from '@shared/constants/motion';

const PRESSED_OPACITY = 0.7;
const PRESSED_SCALE = 0.97;

/** What `<Ripple />` needs to follow a finger. */
export type Press = Readonly<{
  /** 0 at rest, 1 while pressed. */
  progress: SharedValue<number>;
  /** The last place that was touched, on the page. */
  touch: SharedValue<Readonly<{ x: number; y: number }> | null>;
}>;

/**
 * Press feedback for touchables, the way of each platform. On an iPhone the control fades and gets a
 * little smaller. On Android it stays as it is, and a `<Ripple press={press} />` inside it answers.
 * With Reduce Motion nothing moves, and the press still shows. Spread `handlers` on a Pressable and
 * apply `animatedStyle` to an `Animated.View` inside it.
 */
export function usePressFeedback() {
  const isReducedMotion = useReducedMotion();
  const hasRipple = Platform.OS === 'android';
  const progress = useSharedValue(0);
  const touch = useSharedValue<Readonly<{ x: number; y: number }> | null>(null);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: hasRipple ? 1 : interpolate(progress.value, [0, 1], [1, PRESSED_OPACITY]),
    transform: [
      {
        scale:
          hasRipple || isReducedMotion
            ? 1
            : interpolate(progress.value, [0, 1], [1, PRESSED_SCALE]),
      },
    ],
  }));

  const onPressIn = useCallback(
    (event: GestureResponderEvent) => {
      touch.set({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY });
      progress.set(withTiming(1, { duration: isReducedMotion ? 0 : MOTION_MS.press }));
    },
    [isReducedMotion, progress, touch],
  );

  const onPressOut = useCallback(() => {
    // The ripple needs a moment to be seen after a quick tap.
    const duration = hasRipple ? MOTION_MS.ripple : MOTION_MS.press;
    progress.set(withTiming(0, { duration: isReducedMotion ? 0 : duration }));
  }, [hasRipple, isReducedMotion, progress]);

  return { animatedStyle, handlers: { onPressIn, onPressOut }, press: { progress, touch } };
}
