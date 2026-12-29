import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
  },
  // The Header pads itself; everything below it gets the screen gutter.
  body: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.lg,
  },
  group: {
    gap: theme.spacing.sm,
  },
  answer: {
    gap: theme.spacing.sm,
  },
  contact: {
    alignItems: 'flex-start',
    gap: theme.spacing.sm,
  },
}));
