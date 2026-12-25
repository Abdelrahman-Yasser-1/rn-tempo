import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme, rt) => ({
  numbers: {
    position: 'absolute',
    top: rt.insets.top,
    alignSelf: 'center',
    zIndex: theme.zIndex.toast,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.textPrimary,
  },
  line: { fontVariant: ['tabular-nums'] },
}));
