import { StyleSheet } from 'react-native-unistyles';

import { ROW_HEIGHT } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ROW_HEIGHT,
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.shapes.field,
    variants: {
      selected: {
        true: { backgroundColor: theme.colors.background },
        false: {},
      },
    },
  },
  label: {
    flex: 1,
  },
  outer: {
    alignItems: 'center',
    justifyContent: 'center',
    // At the end, also when there is no label.
    marginStart: 'auto',
    width: theme.spacing.xl,
    height: theme.spacing.xl,
    borderWidth: 2,
    borderRadius: theme.radii.full,
    borderColor: theme.colors.borderStrong,
    variants: {
      selected: {
        true: { borderColor: theme.colors.primary },
        false: {},
      },
      disabled: {
        true: { borderColor: theme.colors.border, opacity: 0.5 },
        false: {},
      },
    },
  },
  dot: {
    width: theme.spacing.md,
    height: theme.spacing.md,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primary,
  },
}));
