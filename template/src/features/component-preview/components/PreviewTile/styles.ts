import { StyleSheet } from 'react-native-unistyles';

const PAGE_HEIGHT = 560;

export const styles = StyleSheet.create((theme) => ({
  tile: (isRtl: boolean) => ({
    direction: isRtl ? 'rtl' : 'ltr',
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
    borderRadius: theme.shapes.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  }),
  page: {
    height: PAGE_HEIGHT,
  },
}));
