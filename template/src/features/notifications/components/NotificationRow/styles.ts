import { StyleSheet } from 'react-native-unistyles';

const DOT_SIZE = 10;

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.gutter,
    paddingVertical: theme.spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    variants: {
      pressed: {
        true: { backgroundColor: theme.colors.surfaceVariant },
        false: {},
      },
    },
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    marginTop: theme.spacing.sm,
    borderRadius: theme.radii.full,
    variants: {
      unread: {
        true: { backgroundColor: theme.colors.accent },
        false: {},
      },
    },
  },
  texts: {
    flex: 1,
    gap: theme.spacing.xs,
  },
}));
