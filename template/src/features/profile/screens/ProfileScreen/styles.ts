import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    gap: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
  },
  card: {
    alignItems: 'center',
    gap: theme.spacing.xl,
    marginHorizontal: theme.spacing.gutter,
    padding: theme.spacing.gutter,
    paddingTop: theme.spacing.xxl,
    borderRadius: theme.shapes.hero,
    backgroundColor: theme.colors.surface,
  },
  texts: {
    alignSelf: 'stretch',
    gap: theme.spacing.xs,
  },
}));
