import { LiquidGlassView } from '@callstack/liquid-glass';
import { View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

import { styles } from './styles';
import type { GlassSurfaceProps } from './types';
import { useGlassSurface } from './useGlassSurface';

/**
 * Surface for what floats over content: Liquid Glass on iOS 26, a solid surface with a border and
 * a shadow everywhere else. Glass disappears for good when it or a view around it fades, so say with
 * `isInPlace` when such an animation is over.
 */
export function GlassSurface({
  style,
  solidStyle = styles.solid,
  tint,
  interactive: isInteractive = false,
  isInPlace = true,
  testID,
  children,
}: GlassSurfaceProps) {
  const { theme } = useUnistyles();
  const isGlass = useGlassSurface();

  if (!isGlass) {
    return (
      <View testID={testID} style={[solidStyle, style]}>
        {children}
      </View>
    );
  }
  return (
    <LiquidGlassView
      testID={testID}
      style={style}
      effect={isInPlace ? 'regular' : 'none'}
      // The app can be dark on a light phone.
      colorScheme={theme.name}
      interactive={isInteractive}
      tintColor={tint === undefined ? undefined : theme.colors[tint]}
    >
      {children}
    </LiquidGlassView>
  );
}
