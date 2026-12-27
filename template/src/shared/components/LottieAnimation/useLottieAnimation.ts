import { useMemo } from 'react';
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
}: Pick<LottieAnimationProps, 'name' | 'loop' | 'color'>) {
  const { theme } = useUnistyles();
  const isReducedMotion = useReducedMotion();
  const { colors } = theme;
  const source = useMemo(
    () => paintAnimation(ANIMATIONS[name], { ...colors, primary: colors[color] }),
    [name, colors, color],
  );

  return isReducedMotion
    ? { source, autoPlay: false, loop: false, progress: 1 }
    : { source, autoPlay: true, loop: shouldLoop };
}
