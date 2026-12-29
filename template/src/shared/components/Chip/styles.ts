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
    borderColor: 'transparent',
    // A chip that only tells something is grey. One that can be pressed is white, with a line that
    // shows it on a sheet, which is white too.
    backgroundColor: theme.colors.surfaceVariant,
    variants: {
      interactive: {
        true: { borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
        false: {},
      },
      selected: {
        true: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary },
        false: {},
      },
      disabled: {
        true: { opacity: 0.5 },
        false: {},
      },
    },
  },
}));
