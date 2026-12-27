import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS } from '@shared/constants/motion';
import { useRtl } from '@shared/hooks';

type SwitchSize = Readonly<{
  width: number;
  height: number;
  thumbWidth: number;
  thumbHeight: number;
  /** Space between the track edge and the thumb. */
  inset: number;
  /** Size of the thumb while off, as a part of its full size. */
  offScale: number;
}>;

/** In points: the switch of iOS 26, or the one of Material 3. */
export const switchSizeFor = (platform: string): SwitchSize =>
  platform === 'ios'
    ? { width: 64, height: 28, thumbWidth: 39, thumbHeight: 24, inset: 2, offScale: 1 }
    : { width: 52, height: 32, thumbWidth: 24, thumbHeight: 24, inset: 4, offScale: 2 / 3 };

export const SWITCH_SIZE = switchSizeFor(Platform.OS);

const TRAVEL = SWITCH_SIZE.width - SWITCH_SIZE.thumbWidth - SWITCH_SIZE.inset * 2;

/** Slides the thumb from edge to edge, and fades in what a switch looks like while it is on. */
export function useSwitch(isOn: boolean) {
  const isReducedMotion = useReducedMotion();
  const direction = useRtl() ? -1 : 1;
  const progress = useSharedValue(isOn ? 1 : 0);
  const wasOnRef = useRef(isOn);

  useEffect(() => {
    if (wasOnRef.current === isOn) {
      return;
    }
    wasOnRef.current = isOn;
    progress.set(withTiming(isOn ? 1 : 0, { duration: isReducedMotion ? 0 : MOTION_MS.base }));
  }, [isOn, isReducedMotion, progress]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: direction * TRAVEL * progress.value },
      { scale: interpolate(progress.value, [0, 1], [SWITCH_SIZE.offScale, 1]) },
    ],
  }));
  const onStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return { thumbStyle, onStyle };
}
