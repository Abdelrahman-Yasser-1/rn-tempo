import { useEffect, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { CANVAS, type FanPlace } from '@features/onboarding/utils/fanPlaces';
import { OPEN_SPRING } from '@shared/constants/motion';

/** How far a card is on its way to its own place while the fan is closed. */
const CLOSED = 0.35;

/** Fits the drawing into the room that the text leaves, and opens it with its slide. */
export function useCardFan(isOpen: boolean) {
  const isReducedMotion = useReducedMotion();
  const [scale, setScale] = useState(1);
  const open = useSharedValue(isReducedMotion ? 1 : 0);

  useEffect(() => {
    if (isReducedMotion) {
      open.set(1);
      return;
    }
    // A slide that has left the screen closes at once, ready for the next time.
    open.set(isOpen ? withSpring(1, OPEN_SPRING) : 0);
  }, [isOpen, isReducedMotion, open]);

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setScale(Math.min(width / CANVAS.width, height / CANVAS.height));
  };

  return { scale, open, onLayout };
}

/** Moves one card from the middle of the pack to its place while it turns. */
export function useFanCard(
  { start, top, width, height, turn }: FanPlace,
  open: SharedValue<number>,
) {
  const toMiddleX = CANVAS.width / 2 - (start + width / 2);
  const toMiddleY = CANVAS.height / 2 - (top + height / 2);

  return useAnimatedStyle(() => {
    const away = (1 - open.value) * (1 - CLOSED);
    return {
      transform: [
        { translateX: toMiddleX * away },
        { translateY: toMiddleY * away },
        { rotate: `${String(turn * open.value)}deg` },
      ],
    };
  });
}
