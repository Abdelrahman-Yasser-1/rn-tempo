import { StyleSheet } from 'react-native-unistyles';

const MIN_HEIGHT = 208;
/** How far the logo goes out of the card. */
const CROP = 46;

export const styles = StyleSheet.create((theme) => ({
  root: {
    minHeight: MIN_HEIGHT,
    justifyContent: 'space-between',
    gap: theme.spacing.lg,
    marginHorizontal: theme.spacing.gutter,
    padding: theme.spacing.xl,
    overflow: 'hidden',
    borderRadius: theme.shapes.hero,
    backgroundColor: theme.colors.hero,
  },
  logo: (isRtl: boolean) => ({
    position: 'absolute' as const,
    top: theme.spacing.xl + theme.spacing.lg,
    end: isRtl ? theme.spacing.sm : -CROP,
  }),
  // Leaves room for the logo.
  title: {
    maxWidth: '62%',
  },
}));
