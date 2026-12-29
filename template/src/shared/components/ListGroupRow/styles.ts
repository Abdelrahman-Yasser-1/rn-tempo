import { StyleSheet } from 'react-native-unistyles';

import { ROW_HEIGHT } from '@shared/constants/touch';

export const styles = StyleSheet.create((theme) => ({
  root: {
    minHeight: ROW_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xs,
  },
}));
