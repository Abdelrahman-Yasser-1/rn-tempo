import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  header: {
    minHeight: MIN_TOUCH_TARGET + theme.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    variants: {
      disabled: {
        true: { opacity: 0.5 },
        false: {},
      },
    },
  },
  titles: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  // Stays mounted, so what somebody typed in it is still there after closing.
  panel: {
    overflow: 'hidden',
    variants: {
      expanded: {
        true: {},
        false: { display: 'none' },
      },
    },
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
  },
}));
