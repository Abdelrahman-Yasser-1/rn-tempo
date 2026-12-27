import { StyleSheet } from 'react-native-unistyles';

import { TILE_SIZE } from '@shared/constants/icon';
import { MIN_TOUCH_TARGET } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    variants: {
      divider: {
        true: {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.divider,
        },
        false: {},
      },
      grouped: {
        true: {
          borderRadius: theme.shapes.row,
          overflow: 'hidden',
          backgroundColor: theme.colors.surface,
        },
        false: {},
      },
    },
  },
  // Begins where the text does, as in the Settings of an iPhone.
  line: (hasTile: boolean) => ({
    position: 'absolute',
    top: 0,
    start: theme.spacing.lg + (hasTile ? TILE_SIZE + theme.spacing.md : 0),
    end: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.divider,
  }),
}));
