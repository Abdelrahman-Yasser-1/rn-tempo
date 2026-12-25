import { StyleSheet } from 'react-native-unistyles';

const SIZE = 56;

export const styles = StyleSheet.create((theme) => ({
  root: (bottomInset: number) => ({
    position: 'absolute',
    end: theme.spacing.lg,
    bottom: bottomInset + theme.spacing.lg,
    zIndex: theme.zIndex.sticky,
  }),
  shape: {
    borderRadius: theme.radii.full,
  },
  solid: {
    backgroundColor: theme.colors.primary,
    ...theme.shadows.md,
  },
  button: {
    minWidth: SIZE,
    height: SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    variants: {
      isExtended: {
        true: { paddingHorizontal: theme.spacing.xl },
        false: {},
      },
    },
  },
}));
