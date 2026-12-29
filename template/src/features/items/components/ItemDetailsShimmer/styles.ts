import { StyleSheet } from 'react-native-unistyles';

import { pictureFrame } from '@features/items/utils/pictureFrame';

export const styles = StyleSheet.create((theme, rt) => ({
  picture: {
    ...pictureFrame(rt.screen),
    backgroundColor: theme.colors.surfaceVariant,
  },
  texts: {
    gap: theme.spacing.md,
    padding: theme.spacing.gutter,
  },
}));
