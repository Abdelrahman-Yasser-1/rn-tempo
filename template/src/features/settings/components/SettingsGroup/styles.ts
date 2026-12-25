import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
  },
  title: {
    paddingHorizontal: theme.spacing.lg,
  },
  rows: {
    overflow: 'hidden',
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
}));
