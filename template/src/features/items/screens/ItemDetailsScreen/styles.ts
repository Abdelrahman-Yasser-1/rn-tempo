import { StyleSheet } from 'react-native-unistyles';

import { pictureFrame } from '@features/items/utils/pictureFrame';

export const styles = StyleSheet.create((theme, rt) => ({
  content: {
    flexGrow: 1,
    paddingBottom: theme.spacing.lg,
  },
  picture: pictureFrame(rt.screen),
  body: {
    gap: theme.spacing.lg,
    paddingTop: theme.spacing.gutter,
    paddingHorizontal: theme.spacing.gutter,
  },
  // A long name leaves the price its line, and the two never touch.
  name: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xs,
  },
  title: {
    flexShrink: 1,
  },
  text: {
    paddingHorizontal: theme.spacing.xs,
  },
}));
