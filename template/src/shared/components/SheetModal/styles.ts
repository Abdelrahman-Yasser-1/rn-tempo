import { StyleSheet } from 'react-native-unistyles';

import { SHEET_EDGE } from '@theme/sheetSpace';

export const styles = StyleSheet.create((theme) => ({
  // Cuts off what scrolls below the round corners.
  frame: {
    marginHorizontal: SHEET_EDGE,
    borderRadius: theme.shapes.sheet,
    overflow: 'hidden',
  },
  background: {
    borderRadius: theme.shapes.sheet,
    backgroundColor: theme.colors.surface,
  },
  // The round button closes the sheet, and all of its top can be dragged.
  handle: {
    backgroundColor: 'transparent',
  },
}));
