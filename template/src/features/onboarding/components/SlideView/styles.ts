import { StyleSheet } from 'react-native-unistyles';

import { px } from '@theme/index';

export const styles = StyleSheet.create((theme) => ({
  slide: (width: number) => ({
    width,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
    gap: theme.spacing.lg,
  }),
  iconCircle: {
    width: px(144),
    height: px(144),
    borderRadius: px(72),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
  },
}));
