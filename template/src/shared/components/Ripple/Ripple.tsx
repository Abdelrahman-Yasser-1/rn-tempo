import { Platform } from 'react-native';
import Animated from 'react-native-reanimated';

import { styles } from './styles';
import type { RippleProps } from './types';
import { useRipple } from './useRipple';

/**
 * The answer of Material to a finger: a circle that grows from the place that was touched. Nothing
 * on an iPhone. It belongs first inside a round shape with `overflow: 'hidden'`, which cuts it off.
 * React Native's own `android_ripple` is a rectangle that no corner cuts.
 */
export function Ripple(props: RippleProps) {
  return Platform.OS === 'android' ? <Layer {...props} /> : null;
}

function Layer({ press, color, testID }: RippleProps) {
  const { areaRef, circleStyle } = useRipple(press);

  return (
    <Animated.View
      ref={areaRef}
      testID={testID}
      style={styles.area}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      collapsable={false}
    >
      <Animated.View style={[styles.circle(color), circleStyle]} />
    </Animated.View>
  );
}
