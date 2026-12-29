import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.lg,
  },
  // The groups bring their own space at the sides.
  search: {
    paddingHorizontal: theme.spacing.gutter,
  },
}));
