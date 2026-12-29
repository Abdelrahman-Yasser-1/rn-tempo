import { StyleSheet } from 'react-native-unistyles';

const WAITING_HEIGHT = 204;

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.gutter,
  },
  title: {
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  waiting: {
    flexBasis: '40%',
    flexGrow: 1,
    height: WAITING_HEIGHT,
    overflow: 'hidden',
    borderRadius: theme.shapes.card,
  },
}));
