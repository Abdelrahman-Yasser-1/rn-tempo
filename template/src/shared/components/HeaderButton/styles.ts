import { StyleSheet } from 'react-native-unistyles';

/** Mark on a button for something new, with its ring. */
const DOT = 12;

export const styles = StyleSheet.create((theme) => ({
  root: {
    borderRadius: theme.shapes.control,
  },
  // Where there is no glass.
  solid: {
    backgroundColor: theme.colors.surface,
  },
  // Inside the button, because round glass cuts off what sticks out.
  dot: {
    position: 'absolute',
    top: theme.spacing.md,
    end: theme.spacing.md,
    width: DOT,
    height: DOT,
    borderWidth: 2,
    borderRadius: theme.radii.full,
    borderColor: theme.colors.surface,
    backgroundColor: theme.colors.accent,
  },
}));
