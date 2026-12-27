import { StyleSheet } from 'react-native-unistyles';

const LOGO_SIZE = 96;

export const styles = StyleSheet.create((theme, runtime) => ({
  root: {
    flex: 1,
    justifyContent: 'center',
    gap: theme.spacing.xl,
    paddingHorizontal: theme.spacing.xl,
    paddingTop: runtime.insets.top,
    paddingBottom: runtime.insets.bottom,
    backgroundColor: theme.colors.background,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  texts: {
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  actions: {
    gap: theme.spacing.sm,
  },
}));
