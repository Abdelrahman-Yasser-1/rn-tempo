import { useEffect, useRef } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS, MOTION_OFFSET } from '@shared/constants/motion';

/** Style that shakes sideways, once, each time `isWrong` becomes true. */
export function useShake(isWrong: boolean) {
  const isReducedMotion = useReducedMotion();
  const offset = useSharedValue(0);
  const wasWrongRef = useRef(isWrong);

  useEffect(() => {
    const didBecomeWrong = isWrong && !wasWrongRef.current;
    wasWrongRef.current = isWrong;
    if (!didBecomeWrong || isReducedMotion) {
      return;
    }
    const swing = { duration: MOTION_MS.swing };
    offset.set(
      withSequence(
        withTiming(-MOTION_OFFSET.shake, swing),
        withTiming(MOTION_OFFSET.shake, swing),
        withTiming(-MOTION_OFFSET.shake / 2, swing),
        withTiming(MOTION_OFFSET.shake / 2, swing),
        withTiming(0, swing),
      ),
    );
  }, [isWrong, isReducedMotion, offset]);

  return useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
}
