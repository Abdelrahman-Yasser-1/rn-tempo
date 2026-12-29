import { StyleSheet } from 'react-native-unistyles';

const MIN_WIDTH = 150;

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  half: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: MIN_WIDTH,
  },
}));
