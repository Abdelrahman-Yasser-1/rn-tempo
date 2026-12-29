import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET } from '@shared/constants/touch';
import { buttonVariantStyles } from '@theme/buttonVariants';
import { FIELD_HEIGHT } from '@theme/fieldFrame';

export const styles = StyleSheet.create((theme) => ({
  root: {
    variants: {
      fullWidth: {
        true: { alignSelf: 'stretch' },
        false: { alignSelf: 'flex-start' },
      },
    },
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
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
        sm: {
          minHeight: MIN_TOUCH_TARGET,
          paddingVertical: theme.spacing.sm,
          paddingHorizontal: theme.spacing.gutter,
        },
        md: {
          minHeight: FIELD_HEIGHT,
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.xl,
        },
        lg: {
          minHeight: FIELD_HEIGHT + theme.spacing.sm,
          paddingVertical: theme.spacing.lg,
          paddingHorizontal: theme.spacing.xl,
        },
      },
    },
    compoundVariants: [
      // A link reads as text: no box padding, the hit area comes from the slop.
      {
        variant: 'link',
        styles: {
          paddingVertical: theme.spacing.xs,
          paddingHorizontal: theme.spacing.none,
          minHeight: 0,
        },
      },
    ],
  },
  // Applied on top of `container` while pressed.
  pressed: {
    variants: {
      variant: buttonVariantStyles(theme, ({ pressedBackground }) => ({
        backgroundColor: pressedBackground,
      })),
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
  // Link label while pressed.
  pressedLabel: { textDecorationLine: 'underline' },
}));
