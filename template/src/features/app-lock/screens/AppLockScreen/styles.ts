import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    gap: theme.spacing.xl,
  },
  message: {
    paddingHorizontal: theme.spacing.gutter,
  },
}));
