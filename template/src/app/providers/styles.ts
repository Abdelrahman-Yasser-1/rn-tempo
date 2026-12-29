import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: { flex: 1 },
  curtain: {
    ...StyleSheet.absoluteFillObject,
    zIndex: theme.zIndex.toast,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
}));
