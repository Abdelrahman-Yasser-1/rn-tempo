import { StyleSheet } from 'react-native-unistyles';

import type { RadiusKey } from '@theme/tokens';

type Frame = { width?: number; height?: number; radius?: RadiusKey };

export const styles = StyleSheet.create((theme) => ({
  container: (frame: Frame) => ({
    width: frame.width,
    height: frame.height,
    borderRadius: frame.radius ? theme.radii[frame.radius] : undefined,
    overflow: 'hidden' as const,
    variants: {
      transparent: {
        true: {},
        false: { backgroundColor: theme.colors.surfaceVariant },
      },
    },
  }),
  image: {
    width: '100%' as const,
    height: '100%' as const,
  },
  placeholder: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
  },
  /** In the middle, on the ground that is there. */
  middle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retry: {
    position: 'absolute',
    bottom: theme.spacing.md,
    end: theme.spacing.md,
    padding: theme.spacing.sm,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.surface,
  },
  fallback: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
    alignItems: 'center',
    justifyContent: 'center',
    variants: {
      transparent: {
        true: {},
        false: { backgroundColor: theme.colors.surfaceVariant },
      },
    },
  },
}));
