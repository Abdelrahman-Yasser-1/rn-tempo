import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  slide: (width: number) => ({ width }),
  texts: {
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
  },
}));
