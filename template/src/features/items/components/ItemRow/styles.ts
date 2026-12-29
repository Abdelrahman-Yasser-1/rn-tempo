import { StyleSheet } from 'react-native-unistyles';

const PICTURE_GROUND = 68;

export const styles = StyleSheet.create((theme) => ({
  place: {
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    padding: theme.spacing.sm,
    paddingEnd: theme.spacing.gutter,
    // Cuts off the ripple.
    overflow: 'hidden',
    borderRadius: theme.shapes.card,
    backgroundColor: theme.colors.surface,
  },
  picture: {
    width: PICTURE_GROUND,
    height: PICTURE_GROUND,
    overflow: 'hidden',
    borderRadius: theme.shapes.media,
  },
  texts: {
    flex: 1,
  },
}));
