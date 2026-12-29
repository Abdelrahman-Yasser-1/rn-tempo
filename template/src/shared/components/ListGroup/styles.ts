import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.gutter,
  },
  // The same edge as the content of the rows.
  title: {
    paddingHorizontal: theme.spacing.lg,
  },
  group: {
    // Cuts off the ripple of the first and the last row.
    overflow: 'hidden',
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.shapes.group,
    backgroundColor: theme.colors.surface,
  },
}));
