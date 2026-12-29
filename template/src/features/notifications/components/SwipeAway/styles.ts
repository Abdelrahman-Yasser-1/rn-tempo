import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  behind: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.gutter,
    backgroundColor: theme.colors.error,
  },
  content: {
    backgroundColor: theme.colors.background,
  },
}));
