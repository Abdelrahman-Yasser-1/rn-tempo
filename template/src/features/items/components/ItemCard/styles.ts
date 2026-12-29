import { StyleSheet } from 'react-native-unistyles';

const PICTURE_HEIGHT = 128;

export const styles = StyleSheet.create((theme) => ({
  // Two in a row, whatever their names are.
  place: {
    flexBasis: '40%',
    flexGrow: 1,
  },
  card: {
    gap: theme.spacing.sm,
    padding: theme.spacing.sm,
    paddingBottom: theme.spacing.lg,
    // Cuts off the ripple.
    overflow: 'hidden',
    borderRadius: theme.shapes.card,
    backgroundColor: theme.colors.surface,
  },
  picture: {
    height: PICTURE_HEIGHT,
    overflow: 'hidden',
    borderRadius: theme.shapes.media,
  },
  texts: {
    paddingHorizontal: theme.spacing.sm,
  },
}));
