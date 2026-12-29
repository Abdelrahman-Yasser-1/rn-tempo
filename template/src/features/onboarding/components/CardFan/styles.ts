import { StyleSheet } from 'react-native-unistyles';

import { CANVAS, type FanPlace } from '@features/onboarding/utils/fanPlaces';

export const styles = StyleSheet.create((theme) => ({
  room: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvas: (scale: number) => ({
    ...CANVAS,
    // One drawing for every language: mirrored places would not fit the turns of the cards.
    direction: 'ltr',
    transform: [{ scale }],
  }),
  card: ({ start, top, width, height, background }: FanPlace) => ({
    position: 'absolute',
    start,
    top,
    width,
    height,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.shapes.card,
    backgroundColor: theme.colors[background],
    ...theme.shadows.lg,
  }),
  topWord: {
    transform: [{ scale: 1.35 }],
  },
}));
