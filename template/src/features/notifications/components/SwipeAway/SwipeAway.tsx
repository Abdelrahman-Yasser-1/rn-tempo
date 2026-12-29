import { useLayoutEffect, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@shared/components';
import { MOTION_MS } from '@shared/constants/motion';
import { useRtl } from '@shared/hooks';

import { styles } from './styles';

export type SwipeAwayProps = Readonly<{
  children: ReactNode;
  /** The row starts in its place again when this changes, because the list uses its views again. */
  itemKey: string;
  /** Called once, when the row has left the screen. */
  onSwipedAway: () => void;
  testID?: string;
}>;

/** How far to the side the finger goes before the row moves, and how far down it is a scroll. */
const START_DISTANCE = 12;
const SCROLL_DISTANCE = 10;
/** Letting go here removes the row: this part of the width, or this many points a second. */
const FAR_ENOUGH = 0.3;
const FAST_ENOUGH = 500;

/**
 * A row that the finger pushes off the screen: to the left, and in Arabic to the right. All of it
 * runs on the UI thread, so nothing renders while the finger moves. Also give the row an
 * accessibility action, because a screen reader cannot swipe a row.
 */
export function SwipeAway({ children, itemKey, onSwipedAway, testID }: SwipeAwayProps) {
  const { width } = useWindowDimensions();
  const isReducedMotion = useReducedMotion();
  const isRtl = useRtl();
  const direction = isRtl ? 1 : -1;
  const translateX = useSharedValue(0);

  // Before the next frame, so a view that the list uses again never shows its new row pushed away.
  useLayoutEffect(() => {
    translateX.set(0);
  }, [itemKey, translateX]);

  const pan = usePanGesture({
    activeOffsetX: direction * START_DISTANCE,
    failOffsetY: [-SCROLL_DISTANCE, SCROLL_DISTANCE],
    testID: testID === undefined ? undefined : `${testID}.pan`,
    onUpdate: ({ translationX }) => {
      'worklet';
      translateX.set(isRtl ? Math.max(0, translationX) : Math.min(0, translationX));
    },
    onDeactivate: ({ translationX, velocityX, canceled: wasCanceled }) => {
      'worklet';
      const distance = direction * translationX;
      const speed = direction * velocityX;
      const isRemoved =
        !wasCanceled &&
        distance > 0 &&
        (speed > FAST_ENOUGH || (distance > width * FAR_ENOUGH && speed > -FAST_ENOUGH));

      if (isReducedMotion) {
        translateX.set(isRemoved ? direction * width : 0);
        if (isRemoved) {
          scheduleOnRN(onSwipedAway);
        }
        return;
      }
      const timing = { duration: MOTION_MS.base };
      translateX.set(
        isRemoved
          ? // Also when something stops the slide: the person has let go, so the row goes.
            withTiming(direction * width, timing, () => {
              'worklet';
              scheduleOnRN(onSwipedAway);
            })
          : withTiming(0, timing),
      );
    },
  });

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const behindStyle = useAnimatedStyle(() => ({ opacity: translateX.value === 0 ? 0 : 1 }));

  return (
    <View testID={testID} style={styles.root}>
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.behind, behindStyle]}
        testID={testID === undefined ? undefined : `${testID}.behind`}
      >
        <Icon name="trash" color="onError" />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={contentStyle}
          testID={testID === undefined ? undefined : `${testID}.content`}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
