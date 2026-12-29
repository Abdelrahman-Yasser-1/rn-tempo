import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    gap: theme.spacing.xl,
    paddingBottom: theme.spacing.xl,
  },
  body: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.gutter,
    gap: theme.spacing.md,
  },
}));
