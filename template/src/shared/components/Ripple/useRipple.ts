import type { View } from 'react-native';
import {
  interpolate,
  measure,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS } from '@shared/constants/motion';
import { useReducedMotion, type Press } from '@shared/hooks';
import { rippleShape } from '@shared/utils/rippleShape';

/** How much of the colour shows. Material uses a tenth, and text on it can still be read. */
const VEIL = 0.12;
const FIRST_SIZE = 0.2;

/** Grows a circle from the finger and fades it out. With Reduce Motion it only fades. */
export function useRipple({ progress, touch }: Press) {
  const areaRef = useAnimatedRef<View>();
  const isReducedMotion = useReducedMotion();
  const shape = useSharedValue({ x: 0, y: 0, scale: 0 });
  const spread = useSharedValue(0);

  useAnimatedReaction(
    () => touch.value,
    (place, before) => {
      if (place === before) {
        return;
      }
      const box = measure(areaRef);
      if (box === null) {
        return;
      }
      shape.set(rippleShape(box, place));
      spread.set(0);
      spread.set(withTiming(1, { duration: isReducedMotion ? 0 : MOTION_MS.ripple }));
    },
  );

  const circleStyle = useAnimatedStyle(() => ({
    opacity: progress.value * VEIL,
    transform: [
      { translateX: shape.value.x },
      { translateY: shape.value.y },
      { scale: shape.value.scale * interpolate(spread.value, [0, 1], [FIRST_SIZE, 1]) },
    ],
  }));

  return { areaRef, circleStyle };
}
