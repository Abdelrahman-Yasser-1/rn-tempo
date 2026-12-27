import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  root: {
    overflow: 'hidden',
    borderRadius: theme.shapes.group,
    backgroundColor: theme.colors.surface,
  },
}));
