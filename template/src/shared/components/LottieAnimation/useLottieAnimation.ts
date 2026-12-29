import type LottieView from 'lottie-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { useUnistyles } from 'react-native-unistyles';

import { ANIMATIONS } from '@assets/animations';
import { paintAnimation } from '@shared/utils/paintAnimation';

import type { LottieAnimationProps } from './types';

/**
 * The file in the colours of the theme, and how it plays. Lottie cannot be told later not to play, so
 * the setting for motion comes from Reanimated, which knows it before the first frame.
 */
export function useLottieAnimation({
  name,
  loop: shouldLoop = false,
  color = 'primary',
  waiting: isWaiting = false,
}: Pick<LottieAnimationProps, 'name' | 'loop' | 'color' | 'waiting'>) {
  const { theme } = useUnistyles();
  const isReducedMotion = useReducedMotion();
  const { colors } = theme;
  const viewRef = useRef<LottieView>(null);
  const wasWaitingRef = useRef(isWaiting);
  const source = useMemo(
    () => paintAnimation(ANIMATIONS[name], { ...colors, primary: colors[color] }),
    [name, colors, color],
  );

  // Lottie reads `autoPlay` only once, when its view appears.
  useEffect(() => {
    if (wasWaitingRef.current && !isWaiting && !isReducedMotion) {
      viewRef.current?.play();
    }
    wasWaitingRef.current = isWaiting;
  }, [isWaiting, isReducedMotion]);

  return isReducedMotion
    ? { viewRef, source, autoPlay: false, loop: false, progress: 1 }
    : { viewRef, source, autoPlay: !isWaiting, loop: shouldLoop };
}
