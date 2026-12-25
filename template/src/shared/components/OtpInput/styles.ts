import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.xs,
  },
  row: {
    alignSelf: 'center',
  },
  boxes: {
    // Digits read left to right in every locale.
    direction: 'ltr',
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  // Over the boxes and see-through. Not `opacity: 0`: iOS does not offer such a field its autofill.
  input: {
    ...StyleSheet.absoluteFillObject,
    color: 'transparent',
    backgroundColor: 'transparent',
  },
  box: {
    width: MIN_TOUCH_TARGET,
    // Minimum, not fixed: the digit grows with the text size and must not clip.
    minHeight: theme.spacing.xxxl + theme.spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: theme.radii.md,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceVariant,
    variants: {
      focused: {
        true: { borderColor: theme.colors.focus },
        false: {},
      },
      invalid: {
        true: { borderColor: theme.colors.error },
        false: {},
      },
      disabled: {
        true: { backgroundColor: theme.colors.surface },
        false: {},
      },
    },
    compoundVariants: [
      {
        focused: false,
        invalid: false,
        disabled: false,
        styles: { borderColor: theme.colors.borderStrong },
      },
    ],
  },
}));
