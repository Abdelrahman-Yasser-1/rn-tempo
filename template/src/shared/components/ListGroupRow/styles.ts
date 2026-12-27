import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.shapes.row,
    backgroundColor: theme.colors.surface,
  },
  line: {
    position: 'absolute',
    top: 0,
    start: theme.spacing.lg,
    end: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.divider,
  },
}));
