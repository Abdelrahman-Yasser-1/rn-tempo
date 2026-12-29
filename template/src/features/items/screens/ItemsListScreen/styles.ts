import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  search: {
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.md,
  },
  categories: {
    // Only at the start: the chips scroll out at the other edge of the screen.
    paddingStart: theme.spacing.gutter,
    paddingBottom: theme.spacing.md,
  },
  count: {
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.sm,
  },
  // A row has 16 of its own. Together that is the margin of the page.
  body: {
    flex: 1,
    paddingHorizontal: theme.spacing.gutter - theme.spacing.lg,
  },
}));
