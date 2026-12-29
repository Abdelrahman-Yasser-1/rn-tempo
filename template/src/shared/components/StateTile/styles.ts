import { StyleSheet } from 'react-native-unistyles';

const SIZE = 132;
const CORNER = 44;

export const styles = StyleSheet.create((theme) => ({
  root: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.lg,
    overflow: 'hidden',
    borderRadius: CORNER,
    backgroundColor: theme.colors.surface,
  },
}));
