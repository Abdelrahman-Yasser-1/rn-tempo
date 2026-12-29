import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: theme.spacing.md,
    paddingHorizontal: theme.spacing.gutter,
    paddingBottom: theme.spacing.sm,
  },
  body: {
    flex: 1,
  },
}));
