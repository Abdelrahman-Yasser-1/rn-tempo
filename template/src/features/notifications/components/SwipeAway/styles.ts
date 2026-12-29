import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    marginHorizontal: theme.spacing.gutter,
    marginBottom: theme.spacing.sm,
  },
  behind: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.gutter,
    borderRadius: theme.shapes.group,
    backgroundColor: theme.colors.error,
  },
}));
