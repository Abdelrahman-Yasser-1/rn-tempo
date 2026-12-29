import { StyleSheet } from 'react-native-unistyles';

import { HEADER_MIN_HEIGHT, ROUND_BUTTON } from '@shared/constants/touch';

/** Mark on a button for something new, with its ring. */
const DOT = 12;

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
  button: {
    borderRadius: theme.shapes.control,
  },
  // Where there is no glass.
  solid: {
    backgroundColor: theme.colors.surface,
  },
  // Inside the button, because round glass cuts off what sticks out.
  dot: {
    position: 'absolute',
    top: theme.spacing.md,
    end: theme.spacing.md,
    width: DOT,
    height: DOT,
    borderWidth: 2,
    borderRadius: theme.radii.full,
    borderColor: theme.colors.surface,
    backgroundColor: theme.colors.accent,
  },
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
