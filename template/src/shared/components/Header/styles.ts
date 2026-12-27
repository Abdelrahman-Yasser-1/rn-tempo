import { StyleSheet } from 'react-native-unistyles';

import { HEADER_MIN_HEIGHT, MIN_TOUCH_TARGET } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: HEADER_MIN_HEIGHT,
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    variants: {
      variant: {
        default: { backgroundColor: theme.colors.background },
        transparent: { backgroundColor: 'transparent' },
        onColor: { backgroundColor: theme.colors.primary },
      },
    },
  },
  // Round buttons keep the distance from the edge that the system's own have.
  roundButtons: {
    paddingHorizontal: theme.spacing.lg,
  },
  slot: {
    minWidth: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
  },
  buttons: {
    flexDirection: 'row',
    borderRadius: theme.radii.full,
  },
  // Inside the button, because round glass cuts off what sticks out.
  count: {
    position: 'absolute',
    top: theme.spacing.xxs,
    end: theme.spacing.xxs,
  },
  end: {
    justifyContent: 'flex-end',
  },
  titles: {
    flex: 1,
    alignItems: 'center',
  },
  // With the padding of the bar, the edge of the content.
  titlesAtEdge: {
    paddingStart: theme.spacing.xs,
  },
  title: {
    alignSelf: 'stretch',
  },
}));
