import { StyleSheet } from 'react-native-unistyles';

import { fieldFrame, fieldGap } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: fieldGap(theme),
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    ...fieldFrame(theme).idle,
    variants: {
      multiline: {
        true: { alignItems: 'flex-start' },
        false: {},
      },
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
        true: fieldFrame(theme).inert,
        false: {},
      },
    },
  },
  input: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.textPrimary,
    fontFamily: theme.typography.bodyMedium.fontFamily,
    fontSize: theme.typography.body.fontSize,
    variants: {
      multiline: {
        true: { textAlignVertical: 'top' },
        false: {},
      },
      disabled: {
        true: { color: theme.colors.textDisabled },
        false: {},
      },
    },
  },
  // Height of a multiline input showing `lines` lines of body text.
  multilineHeight: (lines: number) => ({
    minHeight: lines * theme.typography.body.lineHeight + theme.spacing.sm * 2,
  }),
  adornment: {
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
