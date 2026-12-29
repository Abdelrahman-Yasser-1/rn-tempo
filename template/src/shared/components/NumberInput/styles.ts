import { StyleSheet } from 'react-native-unistyles';

import { fieldFrame, fieldGap } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: fieldGap(theme),
  },
  // A plain row: the − button is at the start edge, so it follows the layout direction.
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    textAlign: 'center',
    ...fieldFrame(theme).idle,
    color: theme.colors.textPrimary,
    fontFamily: theme.typography.bodyMedium.fontFamily,
    fontSize: theme.typography.body.fontSize,
    variants: {
      focused: {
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
        true: { ...fieldFrame(theme).inert, color: theme.colors.textDisabled },
        false: {},
      },
    },
  },
}));
