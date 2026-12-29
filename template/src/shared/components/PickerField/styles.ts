import { StyleSheet } from 'react-native-unistyles';

import { fieldFrame, fieldGap } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: fieldGap(theme),
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    ...fieldFrame(theme).idle,
    variants: {
      open: {
        true: fieldFrame(theme).inUse,
        false: {},
      },
      invalid: {
        true: fieldFrame(theme).invalid,
        false: {},
      },
      readOnly: {
        true: fieldFrame(theme).inert,
        false: {},
      },
      disabled: {
        true: fieldFrame(theme).inert,
        false: {},
      },
    },
  },
  value: {
    flex: 1,
  },
}));
