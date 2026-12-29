import { StyleSheet } from 'react-native-unistyles';

const DOT = 7;
const ACTIVE = 22;

export const styles = StyleSheet.create((theme) => ({
  dots: {
    flexDirection: 'row',
    gap: theme.spacing.xs + theme.spacing.xxs,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: theme.colors.border,
  },
  active: {
    width: ACTIVE,
    backgroundColor: theme.colors.primary,
  },
}));
