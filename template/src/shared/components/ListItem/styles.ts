import { StyleSheet } from 'react-native-unistyles';

import { ROW_HEIGHT } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    minHeight: ROW_HEIGHT,
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    // Cuts off the ripple.
    overflow: 'hidden',
    variants: {
      divider: {
        true: {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.divider,
        },
        false: {},
      },
    },
  },
}));
