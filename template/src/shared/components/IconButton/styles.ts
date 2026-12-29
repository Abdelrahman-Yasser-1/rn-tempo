import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET, ROUND_BUTTON } from '@shared/constants/touch';
import { buttonVariantStyles } from '@theme/buttonVariants';

export const styles = StyleSheet.create((theme) => ({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    // Cuts off the ripple.
    overflow: 'hidden',
    borderRadius: theme.shapes.control,
    variants: {
      variant: buttonVariantStyles(theme, ({ background, border }) => ({
        backgroundColor: background,
        borderColor: border,
      })),
      size: {
        sm: { padding: theme.spacing.sm },
        md: { minWidth: ROUND_BUTTON, minHeight: ROUND_BUTTON, padding: theme.spacing.md },
        lg: { minWidth: MIN_TOUCH_TARGET, padding: theme.spacing.lg },
      },
    },
  },
  // Applied on top of `container` while disabled.
  disabled: {
    variants: {
      variant: buttonVariantStyles(theme, ({ disabledBackground, disabledBorder }) => ({
        backgroundColor: disabledBackground,
        borderColor: disabledBorder,
      })),
    },
  },
}));
