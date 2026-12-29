import { StyleSheet } from 'react-native-unistyles';

import { HEADER_MIN_HEIGHT, ROUND_BUTTON } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: HEADER_MIN_HEIGHT,
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.gutter,
    variants: {
      variant: {
        default: { backgroundColor: theme.colors.background },
        transparent: { backgroundColor: 'transparent' },
        onColor: { backgroundColor: theme.colors.hero },
      },
    },
  },
  // Both sides grow alike, so the title is in the middle, until it needs the room of the shorter one.
  slot: (buttons: number) => ({
    flexGrow: 1,
    flexBasis: 0,
    minWidth: buttons * ROUND_BUTTON + Math.max(buttons - 1, 0) * theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  }),
  end: {
    justifyContent: 'flex-end',
  },
  titles: {
    flexShrink: 1,
    alignItems: 'center',
  },
  title: {
    alignSelf: 'stretch',
  },
}));
