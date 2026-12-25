import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS } from '@shared/constants/motion';
import { useRtl } from '@shared/hooks';
import { px } from '@theme/index';

import { DOT_PITCH } from './styles';

/** Slides the pill to the dot of the page. In Arabic the pages go to the left. */
export function usePageDots(activeIndex: number) {
  const isRtl = useRtl();
  const isReducedMotion = useReducedMotion();
  const target = (isRtl ? -1 : 1) * activeIndex * px(DOT_PITCH);
  const offset = useSharedValue(target);

  useEffect(() => {
    offset.set(withTiming(target, { duration: isReducedMotion ? 0 : MOTION_MS.base }));
  }, [target, isReducedMotion, offset]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return { pillStyle };
}
