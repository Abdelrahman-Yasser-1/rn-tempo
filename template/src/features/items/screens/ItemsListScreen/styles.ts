import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  search: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
  },
  categories: {
    // Only at the start: the chips scroll out at the other edge of the screen.
    paddingStart: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
  },
  count: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  body: {
    flex: 1,
  },
}));
