import { useEffect, useState } from 'react';
import {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MOTION_MS, MOTION_OFFSET } from '@shared/constants/motion';

import type { AccordionItemProps } from './types';

type UseAccordionItemParams = Pick<
  AccordionItemProps,
  'expanded' | 'defaultExpanded' | 'onToggle' | 'disabled'
>;

const HALF_TURN_DEG = 180;

/**
 * Controlled or uncontrolled expanded state, and how a section opens: it takes its full height at
 * once, then the content fades and slides in. An animated height would need a new layout of the
 * screen for every frame.
 */
export function useAccordionItem({
  expanded: isControlledExpanded,
  defaultExpanded: isDefaultExpanded = false,
  onToggle,
  disabled: isDisabled = false,
}: UseAccordionItemParams) {
  const isReducedMotion = useReducedMotion();
  const [isInternalExpanded, setIsInternalExpanded] = useState(isDefaultExpanded);
  const isExpanded = isControlledExpanded ?? isInternalExpanded;
  const progress = useSharedValue(isExpanded ? 1 : 0);

  // Drive the animation from the resolved state, so a controlled change animates too.
  useEffect(() => {
    progress.set(
      withTiming(isExpanded ? 1 : 0, { duration: isReducedMotion ? 0 : MOTION_MS.base }),
    );
  }, [isExpanded, isReducedMotion, progress]);

  const onPress = () => {
    if (isDisabled) {
      return;
    }
    const willExpand = !isExpanded;
    if (isControlledExpanded === undefined) {
      setIsInternalExpanded(willExpand);
    }
    onToggle?.(willExpand);
  };

  const panelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (progress.value - 1) * MOTION_OFFSET.section }],
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${String(interpolate(progress.value, [0, 1], [0, HALF_TURN_DEG]))}deg` },
    ],
  }));

  return { isExpanded, onPress, panelStyle, chevronStyle };
}
