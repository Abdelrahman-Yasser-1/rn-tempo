import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.xs,
  },
  // The corners of the field below are round, so its label begins a little further in.
  row: {
    paddingHorizontal: theme.spacing.xs + theme.spacing.xxs,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
}));
