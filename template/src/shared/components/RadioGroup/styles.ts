import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.xxs,
    // The corners of the chosen option run along those of the card.
    padding: theme.spacing.sm,
    borderRadius: theme.shapes.group,
    backgroundColor: theme.colors.surface,
  },
}));
