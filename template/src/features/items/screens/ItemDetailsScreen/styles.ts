import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    gap: theme.spacing.md,
  },
  body: {
    gap: theme.spacing.xl,
  },
  // A group of rows has its own margin.
  texts: {
    paddingHorizontal: theme.spacing.gutter,
    gap: theme.spacing.md,
  },
}));
