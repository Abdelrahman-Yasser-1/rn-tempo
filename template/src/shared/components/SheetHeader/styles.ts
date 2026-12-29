import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    paddingStart: theme.spacing.xl,
    paddingEnd: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
  },
  title: {
    flex: 1,
  },
}));
