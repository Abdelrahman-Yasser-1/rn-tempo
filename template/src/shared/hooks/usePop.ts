import { useEffect, useRef } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { POP_SCALE, POP_SPRING } from '@shared/constants/motion';

/** Style that grows back from a smaller size each time `value` changes, for a tick or a counter. */
export function usePop(value: string | number | boolean | undefined) {
  const isReducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const shownValueRef = useRef(value);

  useEffect(() => {
    if (shownValueRef.current === value) {
      return;
    }
    shownValueRef.current = value;
    if (!isReducedMotion) {
      scale.set(POP_SCALE);
      scale.set(withSpring(1, POP_SPRING));
    }
  }, [value, isReducedMotion, scale]);

  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}
