import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    gap: theme.spacing.lg,
  },
  // Where a page has a back button, the header takes most of this room.
  first: {
    paddingTop: theme.spacing.xxxl,
  },
  next: {
    paddingTop: theme.spacing.lg,
  },
  titles: {
    gap: theme.spacing.xs,
    marginBottom: theme.spacing.md,
  },
  belowLogo: {
    marginTop: theme.spacing.md,
  },
}));
