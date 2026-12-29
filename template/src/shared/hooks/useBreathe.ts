import { useEffect } from 'react';
import {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { BREATHE } from '@shared/constants/motion';

/** Fades slowly out and in again while `isMoving`: something is still to come. */
export function useBreathe(isMoving: boolean) {
  const opacity = useSharedValue<number>(BREATHE.high);

  useEffect(() => {
    if (isMoving) {
      opacity.set(withRepeat(withTiming(BREATHE.low, { duration: BREATHE.durationMs }), -1, true));
    }
    return () => {
      cancelAnimation(opacity);
    };
  }, [isMoving, opacity]);

  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}
