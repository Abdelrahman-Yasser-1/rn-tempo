import { StyleSheet } from 'react-native-unistyles';

import { withRoomBelow } from '@theme/roomBelow';
import type { ColorTokens } from '@theme/tokens';

export const styles = StyleSheet.create((theme) => ({
  text: {
    // React Native hides what leaves the box. On Android that cuts the dots of a final ya, because
    // the font reaches lower than the line heights of the type scale.
    overflow: 'visible',
    variants: {
      variant: {
        display: withRoomBelow(theme.typography.display),
        h1: withRoomBelow(theme.typography.h1),
        h2: withRoomBelow(theme.typography.h2),
        h3: withRoomBelow(theme.typography.h3),
        title: withRoomBelow(theme.typography.title),
        body: withRoomBelow(theme.typography.body),
        bodyMedium: withRoomBelow(theme.typography.bodyMedium),
        bodyStrong: withRoomBelow(theme.typography.bodyStrong),
        bodySmall: withRoomBelow(theme.typography.bodySmall),
        label: withRoomBelow(theme.typography.label),
        caption: withRoomBelow(theme.typography.caption),
        button: withRoomBelow(theme.typography.button),
      },
      align: {
        // `auto` follows the writing direction. No value says `end`, see `alignEnd`.
        start: { textAlign: 'auto' },
        center: { textAlign: 'center' },
        end: {},
      },
    },
  },
  alignEnd: (isRtl: boolean) => ({ textAlign: isRtl ? 'left' : 'right' }),
  color: (color: keyof ColorTokens) => ({ color: theme.colors[color] }),
}));
