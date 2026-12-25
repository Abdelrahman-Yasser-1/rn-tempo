import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS } from '@shared/constants/motion';
import { useRtl } from '@shared/hooks/useRtl';

/** The step in range, and the bar: as wide as its track, and moved out of it by what is left to do. */
export function useStepper(total: number, current: number) {
  const isRtl = useRtl();
  const isReducedMotion = useReducedMotion();
  const position = Math.min(Math.max(current, 0), Math.max(total - 1, 0));
  const ratio = (position + 1) / Math.max(total, 1);
  const progress = useSharedValue(ratio);
  const direction = isRtl ? 1 : -1;

  useEffect(() => {
    progress.set(withTiming(ratio, { duration: isReducedMotion ? 0 : MOTION_MS.base }));
  }, [ratio, isReducedMotion, progress]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${String(direction * (1 - progress.value) * 100)}%` }],
  }));

  return { total, position, fillStyle };
}
