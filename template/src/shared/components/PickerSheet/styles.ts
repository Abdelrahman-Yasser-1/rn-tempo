import { StyleSheet } from 'react-native-unistyles';

import { FIELD_HEIGHT } from '@theme/fieldFrame';
import { sheetPadding } from '@theme/sheetSpace';

export const styles = StyleSheet.create((theme, rt) => ({
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
  // Room under the content for the footer that floats over the sheet.
  contentWithFooter: {
    paddingBottom:
      FIELD_HEIGHT + theme.spacing.xl + theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
  footer: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.lg + sheetPadding(rt.insets.bottom),
  },
  footerButton: {
    flex: 1,
  },
}));
