import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS, MOTION_OFFSET } from '@shared/constants/motion';

/**
 * Style of content that comes in: a fade and a short slide up, once, when it is mounted. Never for
 * glass or a view around it, because glass that fades disappears.
 */
export function useEntrance(isAnimated: boolean) {
  const isReducedMotion = useReducedMotion();
  const shouldAnimate = isAnimated && !isReducedMotion;
  const progress = useSharedValue(shouldAnimate ? 0 : 1);

  useEffect(() => {
    progress.set(withTiming(1, { duration: shouldAnimate ? MOTION_MS.base : 0 }));
  }, [shouldAnimate, progress]);

  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * MOTION_OFFSET.entrance }],
  }));
}
