import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    gap: theme.spacing.xl,
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.xl,
  },
  section: {
    gap: theme.spacing.md,
  },
  title: {
    paddingHorizontal: theme.spacing.xs,
  },
}));
