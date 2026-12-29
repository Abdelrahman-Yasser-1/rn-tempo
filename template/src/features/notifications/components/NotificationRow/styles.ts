import { StyleSheet } from 'react-native-unistyles';

const DOT_SIZE = 9;

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.gutter,
    borderWidth: 1,
    borderRadius: theme.shapes.group,
    variants: {
      // White until it is read. Then only a line around it is left.
      unread: {
        true: { borderColor: theme.colors.surface, backgroundColor: theme.colors.surface },
        false: { borderColor: theme.colors.border, backgroundColor: theme.colors.background },
      },
      pressed: {
        true: { backgroundColor: theme.colors.surfaceVariant },
        false: {},
      },
    },
  },
  headline: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  title: {
    flex: 1,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    // In the middle of the first line.
    marginTop: (theme.typography.bodyStrong.lineHeight - DOT_SIZE) / 2,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.accent,
  },
}));
