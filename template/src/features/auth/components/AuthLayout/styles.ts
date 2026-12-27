import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: theme.spacing.lg,
  },
  top: {
    justifyContent: 'flex-start',
  },
  logo: {
    alignItems: 'center',
  },
}));
