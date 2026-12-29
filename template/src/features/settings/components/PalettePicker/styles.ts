import { StyleSheet } from 'react-native-unistyles';

import { heroGradient } from '@theme/index';

const HEIGHT = 118;
/** Space between the card and the ring around the chosen one, and the ring itself. */
const RING = 3;
const CROP = 14;
const CIRCLE = 20;

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: theme.spacing.md,
    rowGap: theme.spacing.gutter,
  },
  option: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: theme.spacing.sm,
  },
  ring: {
    padding: RING,
    borderWidth: RING,
    borderRadius: theme.shapes.group + RING * 2,
    variants: {
      selected: {
        true: { borderColor: theme.colors.primary },
        false: { borderColor: 'transparent' },
      },
    },
  },
  preview: (isRtl: boolean) => ({
    height: HEIGHT,
    overflow: 'hidden' as const,
    borderRadius: theme.shapes.group,
    backgroundColor: theme.colors.hero,
    backgroundImage: heroGradient(theme, isRtl),
  }),
  logo: (isRtl: boolean) => ({
    position: 'absolute' as const,
    top: theme.spacing.xl,
    // The card cuts the bar of the letter, and never the spark, which is on the left in every language.
    end: isRtl ? theme.spacing.md : -CROP,
  }),
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  label: {
    flexShrink: 1,
  },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: theme.radii.full,
    variants: {
      selected: {
        true: { borderColor: theme.colors.primary },
        false: { borderColor: theme.colors.borderStrong },
      },
    },
  },
  dot: {
    width: CIRCLE / 2,
    height: CIRCLE / 2,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primary,
  },
}));
