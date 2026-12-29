import { StyleSheet } from 'react-native-unistyles';

import { FIELD_HEIGHT, fieldFrame, UNSEEN_TEXT } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.md,
  },
  row: {
    alignSelf: 'stretch',
  },
  boxes: {
    // Digits read left to right in every locale.
    direction: 'ltr',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  // Over the boxes and see-through. Not `opacity: 0`: iOS does not offer such a field its autofill.
  input: {
    ...StyleSheet.absoluteFillObject,
    color: UNSEEN_TEXT,
    backgroundColor: 'transparent',
  },
  box: {
    // They share the row. One field lies over all of them, so none is a target.
    flex: 1,
    maxWidth: FIELD_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    ...fieldFrame(theme).idle,
    paddingHorizontal: theme.spacing.none,
    variants: {
      focused: {
        true: { ...fieldFrame(theme).inUse, paddingHorizontal: theme.spacing.none },
        false: {},
      },
      invalid: {
        true: { ...fieldFrame(theme).invalid, paddingHorizontal: theme.spacing.none },
        false: {},
      },
      disabled: {
        true: fieldFrame(theme).inert,
        false: {},
      },
    },
  },
}));
