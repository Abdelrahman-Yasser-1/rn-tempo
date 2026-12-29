import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET } from '@shared/constants/touch';
import { FIELD_HEIGHT, fieldFrame, fieldGap } from '@theme/fieldFrame';
import { sheetPadding } from '@theme/sheetSpace';

export const styles = StyleSheet.create((theme, rt) => ({
  root: {
    gap: fieldGap(theme),
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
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
  // The chips and the trigger sit side by side, so no view overlaps the trigger (an overlay would
  // swallow its taps on Android). The trigger takes the rest of the row, including its own tap area.
  chips: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
  },
  trigger: (hasChips: boolean) => ({
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: hasChips ? 'flex-end' : 'space-between',
    gap: theme.spacing.sm,
    minWidth: MIN_TOUCH_TARGET,
    paddingStart: hasChips ? theme.spacing.xs : theme.spacing.none,
    paddingVertical: theme.spacing.xs,
  }),
  summary: {
    flex: 1,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
  },
  list: {
    paddingBottom: theme.spacing.lg,
  },
  option: {
    paddingHorizontal: theme.spacing.xl,
  },
  description: {
    paddingStart: theme.spacing.xl + theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  footer: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
  // Room under the last option for the footer that floats over the sheet.
  footerSpace: {
    height: FIELD_HEIGHT + theme.spacing.xl + sheetPadding(rt.insets.bottom),
  },
}));
