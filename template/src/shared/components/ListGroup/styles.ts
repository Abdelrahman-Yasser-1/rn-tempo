import { Platform } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

const isIos = Platform.OS === 'ios';

export const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
  },
  // The same edge as the content of the rows.
  title: {
    paddingHorizontal: theme.spacing.lg,
  },
  // Rounds the outer corners of whatever row is first and last. The rows have their own on Android.
  group: {
    overflow: 'hidden',
    borderRadius: theme.shapes.group,
    backgroundColor: isIos ? theme.colors.surface : 'transparent',
  },
  // Every row of an iPhone has a line on top. This pushes the first one out of the group.
  rows: {
    gap: isIos ? theme.spacing.none : theme.spacing.xxs,
    marginTop: isIos ? -StyleSheet.hairlineWidth : 0,
  },
}));
