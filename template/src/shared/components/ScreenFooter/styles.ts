import { StyleSheet } from 'react-native-unistyles';

import type { SpacingKey } from '@theme/tokens';

type Below = Readonly<{ padding: SpacingKey; insetBottom: number }>;

export const styles = StyleSheet.create((theme) => ({
  // The page colour, because the page scrolls behind it while the keyboard is open.
  main: (padding: SpacingKey) => ({
    paddingHorizontal: theme.spacing[padding],
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.colors.background,
  }),
  below: ({ padding, insetBottom }: Below) => ({
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing[padding],
    paddingBottom: insetBottom + theme.spacing.sm,
    backgroundColor: theme.colors.background,
  }),
}));
