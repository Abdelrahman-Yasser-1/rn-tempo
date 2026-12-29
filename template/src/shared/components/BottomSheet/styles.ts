import { StyleSheet } from 'react-native-unistyles';

import { sheetPadding } from '@theme/sheetSpace';

export const styles = StyleSheet.create((theme, rt) => ({
  content: {
    flexShrink: 1,
    paddingHorizontal: theme.spacing.xl,
    paddingBottom: theme.spacing.xl + sheetPadding(rt.insets.bottom),
  },
  footer: {
    backgroundColor: theme.colors.surface,
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
}));
