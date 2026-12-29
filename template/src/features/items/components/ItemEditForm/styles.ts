import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  // The Header pads itself; the form below it gets the screen gutter.
  root: {
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.xl,
    gap: theme.spacing.lg,
  },
}));
