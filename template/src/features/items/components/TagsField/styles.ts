import { StyleSheet } from 'react-native-unistyles';

import { fieldGap } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: fieldGap(theme),
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
}));
