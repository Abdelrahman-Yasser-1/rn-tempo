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
  triggerText: {
    flex: 1,
  },
  sheetContent: {
    paddingBottom: theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
  // Grey, because the sheet is as white as a field.
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    gap: theme.spacing.sm,
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.shapes.control,
    backgroundColor: theme.colors.surfaceVariant,
  },
  searchInput: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.textPrimary,
    fontFamily: theme.typography.body.fontFamily,
    fontSize: theme.typography.body.fontSize,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
}));
