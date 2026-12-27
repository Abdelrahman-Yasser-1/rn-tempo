import { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';

import { largeTitleRange, useLargeTitle } from '@shared/components/Screen';

/** Shows the title of the bar once the large title of the screen has gone under it. */
export function useHeader() {
  const largeTitle = useLargeTitle();

  const titleStyle = useAnimatedStyle(() => ({
    opacity:
      largeTitle === null
        ? 1
        : interpolate(
            largeTitle.scrollY.value,
            largeTitleRange(largeTitle.height.value),
            [0, 1],
            Extrapolation.CLAMP,
          ),
  }));

  return { titleStyle, hasLargeTitle: largeTitle !== null };
}
