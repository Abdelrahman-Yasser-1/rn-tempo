import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET } from '@shared/constants/touch';
import { FIELD_HEIGHT, fieldFrame, fieldGap } from '@theme/fieldFrame';
import { sheetPadding } from '@theme/sheetSpace';

export const styles = StyleSheet.create((theme, rt) => ({
  root: {
    gap: fieldGap(theme),
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    variants: {
      compact: {
        true: { paddingHorizontal: theme.spacing.xs, gap: theme.spacing.xs },
        false: fieldFrame(theme).idle,
      },
      open: {
        true: {},
        false: {},
      },
      invalid: {
        true: {},
        false: {},
      },
      readOnly: {
        true: {},
        false: {},
      },
      disabled: {
        true: { opacity: 0.5 },
        false: {},
      },
    },
    compoundVariants: [
      { compact: false, open: true, styles: fieldFrame(theme).inUse },
      { compact: false, invalid: true, styles: fieldFrame(theme).invalid },
      { compact: false, readOnly: true, styles: fieldFrame(theme).inert },
    ],
  },
  name: {
    flex: 1,
  },
  flag: {
    fontSize: theme.typography.title.fontSize,
  },
  // The dial code reads left to right in every locale.
  dial: {
    writingDirection: 'ltr',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: FIELD_HEIGHT,
    gap: theme.spacing.md,
    marginHorizontal: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.shapes.field,
    variants: {
      selected: {
        true: { backgroundColor: theme.colors.primaryContainer },
        false: {},
      },
    },
  },
  list: {
    paddingBottom: theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
}));
