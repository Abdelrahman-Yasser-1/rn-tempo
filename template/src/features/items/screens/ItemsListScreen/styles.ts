import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  search: {
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.md,
  },
  categories: {
    // Only at the start: the chips scroll out at the other edge of the screen.
    paddingStart: theme.spacing.gutter,
    paddingBottom: theme.spacing.md,
  },
  // As high as the row of chips, so the list below stays where it is.
  waiting: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    height: theme.spacing.xxxl + theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
    overflow: 'hidden',
  },
  // In line with the text inside the field above.
  count: {
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: theme.spacing.sm,
  },
  body: {
    flex: 1,
  },
}));
