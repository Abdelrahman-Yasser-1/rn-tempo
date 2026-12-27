import { StyleSheet } from 'react-native-unistyles';

import { START_SCREEN } from './startScreen';

export const styles = StyleSheet.create((theme) => ({
  root: { flex: 1 },
  // The colour of the native start screen, which is the same in the dark.
  curtain: {
    ...StyleSheet.absoluteFillObject,
    zIndex: theme.zIndex.toast,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: START_SCREEN.background,
  },
  stage: {
    width: START_SCREEN.logo.width * 2,
    height: START_SCREEN.logo.height * 2,
  },
  logo: {
    position: 'absolute',
    top: START_SCREEN.logo.height / 2,
    start: START_SCREEN.logo.width / 2,
    width: START_SCREEN.logo.width,
    height: START_SCREEN.logo.height,
  },
}));
