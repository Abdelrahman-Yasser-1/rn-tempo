import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useUnistyles } from 'react-native-unistyles';

import { LOGO } from './constants';
import { styles } from './styles';
import type { LogoProps } from './types';

/** Part of the tile that the drawing takes. */
const DRAWING_IN_TILE = 0.54;

/**
 * The logo of the app: the drawing alone, or on a dark `tile`. It is decoration unless it gets an
 * `accessibilityLabel`. Its shape is in `constants.ts`.
 */
export function Logo({
  width,
  tile: isTile = false,
  color = isTile ? 'onHero' : 'textPrimary',
  accent = 'spark',
  accessibilityLabel,
  testID,
}: LogoProps) {
  const { theme } = useUnistyles();
  const drawingWidth = isTile ? width * DRAWING_IN_TILE : width;
  const isDecoration = accessibilityLabel === undefined;

  return (
    <View
      accessible={!isDecoration}
      accessibilityRole={isDecoration ? undefined : 'image'}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={isDecoration}
      importantForAccessibility={isDecoration ? 'no-hide-descendants' : 'yes'}
      testID={testID}
      style={isTile ? styles.tile(width) : undefined}
    >
      <Svg
        width={drawingWidth}
        height={(drawingWidth * LOGO.height) / LOGO.width}
        viewBox={LOGO.viewBox}
      >
        <Path d={LOGO.main} fill={theme.colors[color]} />
        <Path d={LOGO.accent} fill={theme.colors[accent]} />
      </Svg>
    </View>
  );
}
