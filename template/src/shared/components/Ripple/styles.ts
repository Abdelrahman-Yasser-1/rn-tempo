import { StyleSheet } from 'react-native-unistyles';

import { RIPPLE_SIZE } from '@shared/utils/rippleShape';

export const styles = StyleSheet.create((theme) => ({
  area: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  circle: (color: string) => ({
    position: 'absolute',
    width: RIPPLE_SIZE,
    height: RIPPLE_SIZE,
    borderRadius: theme.radii.full,
    backgroundColor: color,
  }),
}));
