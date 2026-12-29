import { StyleSheet } from 'react-native-unistyles';

import { fieldFrame, fieldGap } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: fieldGap(theme),
  },
  // The − button is at the start edge, so it follows the layout direction.
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    ...fieldFrame(theme).idle,
    paddingHorizontal: theme.spacing.xs,
    variants: {
      focused: {
        true: { ...fieldFrame(theme).inUse, paddingHorizontal: theme.spacing.xs - 1 },
        false: {},
      },
      invalid: {
        true: { ...fieldFrame(theme).invalid, paddingHorizontal: theme.spacing.xs - 1 },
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
    padding: theme.spacing.none,
    textAlign: 'center',
    color: theme.colors.textPrimary,
    fontFamily: theme.typography.bodyStrong.fontFamily,
    fontSize: theme.typography.body.fontSize,
    variants: {
      disabled: {
        true: { color: theme.colors.textDisabled },
        false: {},
      },
    },
  },
}));
