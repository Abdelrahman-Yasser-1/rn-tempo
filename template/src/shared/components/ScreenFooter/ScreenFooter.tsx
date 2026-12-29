import { View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';

import { styles } from './styles';
import type { ScreenFooterProps } from './types';

/**
 * Buttons that stay at the bottom of a page. When the keyboard opens, the main button moves above
 * it and `more` disappears behind it, so both do not cover a small screen. `Screen` draws it.
 */
export function ScreenFooter({
  children,
  more,
  padding,
  insetBottom,
  size,
  onSizeChange,
  testID,
}: ScreenFooterProps) {
  return (
    <KeyboardStickyView offset={{ opened: size.below }} testID={testID}>
      <View
        style={styles.main(padding)}
        onLayout={({ nativeEvent }) => {
          onSizeChange({ main: nativeEvent.layout.height });
        }}
      >
        {children}
      </View>
      <View
        style={styles.below({ padding, insetBottom })}
        onLayout={({ nativeEvent }) => {
          onSizeChange({ below: nativeEvent.layout.height });
        }}
      >
        {more}
      </View>
    </KeyboardStickyView>
  );
}
