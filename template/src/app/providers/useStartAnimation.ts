import { useEffect, useState } from 'react';
import {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import type { BootstrapState } from '@app/bootstrap/useBootstrap';
import { START_MOTION } from '@shared/constants/motion';

/**
 * Waits while the app starts. Then the logo takes its beat and the curtain opens. The time is a timer
 * and not the end of the animation, so the curtain also opens when Lottie cannot play.
 */
export function useStartAnimation(status: BootstrapState['status']) {
  const isReducedMotion = useReducedMotion();
  const [isGone, setIsGone] = useState(false);
  const leaving = useSharedValue(0);
  const isStarting = status === 'loading';
  const hasBeat = status === 'ready' && !isReducedMotion;

  useEffect(() => {
    if (isStarting || isGone) {
      return;
    }
    const pause = hasBeat ? START_MOTION.beatMs : 0;
    // A fade is no movement, so it also runs with reduced motion. Without it, an empty window shows
    // for a moment before the first screen is drawn.
    const fade = { duration: START_MOTION.leaveMs, reduceMotion: ReduceMotion.Never };
    leaving.set(withDelay(pause, withTiming(1, fade), ReduceMotion.Never));
    const timer = setTimeout(() => {
      setIsGone(true);
    }, pause + START_MOTION.leaveMs);
    return () => {
      clearTimeout(timer);
    };
  }, [isStarting, isGone, hasBeat, leaving]);

  const curtainStyle = useAnimatedStyle(() => ({ opacity: 1 - leaving.value }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + (isReducedMotion ? 0 : leaving.value * (START_MOTION.logoScale - 1)) },
    ],
  }));

  return { isGone, hasBeat, curtainStyle, logoStyle };
}
