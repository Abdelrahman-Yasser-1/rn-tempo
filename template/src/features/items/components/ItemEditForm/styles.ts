import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.lg,
  },
}));
