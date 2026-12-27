import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  place: {
    alignSelf: 'flex-start',
  },
  root: {
    // The visible chip is smaller than the touch target; hitSlop makes up the difference.
    minHeight: theme.spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xs,
    borderWidth: 1,
    // Cuts off the ripple.
    overflow: 'hidden',
    borderRadius: theme.shapes.chip,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    variants: {
      interactive: { true: {}, false: {} },
      selected: {
        true: {
          borderColor: theme.colors.primary,
          backgroundColor: theme.colors.primaryContainer,
        },
        false: {},
      },
      disabled: {
        true: { opacity: 0.5 },
        false: {},
      },
    },
    compoundVariants: [
      { selected: false, interactive: true, styles: { borderColor: theme.colors.borderStrong } },
    ],
  },
}));
