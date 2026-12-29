import { Platform } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { MIN_TOUCH_TARGET } from '@shared/constants/touch';
import type { AppTheme } from '@theme/tokens';

import { SWITCH_SIZE } from './useSwitch';

const isIos = Platform.OS === 'ios';

/** An iPhone's thumb is white in the dark too, until it lies on the white of a switch that is on. */
const iosThumb = ({ name, colors }: AppTheme) =>
  name === 'dark' ? colors.textPrimary : colors.surface;

export const styles = StyleSheet.create((theme) => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET,
    gap: theme.spacing.md,
    variants: {
      labelPosition: {
        start: { justifyContent: 'space-between' },
        end: { justifyContent: 'flex-start' },
      },
    },
  },
  label: {
    flexShrink: 1,
  },
  track: {
    width: SWITCH_SIZE.width,
    height: SWITCH_SIZE.height,
    borderRadius: theme.radii.full,
    overflow: 'hidden',
    variants: {
      disabled: {
        true: { opacity: 0.5 },
        false: {},
      },
    },
  },
  // Material draws a line around a switch that is off, an iPhone fills it. In the dark that fill
  // would be as light as the thumb.
  trackOff: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: theme.radii.full,
    borderWidth: 2,
    borderColor: theme.colors.borderStrong,
    backgroundColor:
      isIos && theme.name === 'light' ? theme.colors.borderStrong : theme.colors.surfaceVariant,
  },
  trackOn: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.primary,
  },
  thumb: {
    position: 'absolute',
    top: (SWITCH_SIZE.height - SWITCH_SIZE.thumbHeight) / 2,
    start: SWITCH_SIZE.inset,
    width: SWITCH_SIZE.thumbWidth,
    height: SWITCH_SIZE.thumbHeight,
    borderRadius: theme.radii.full,
    overflow: 'hidden',
    backgroundColor: isIos ? iosThumb(theme) : theme.colors.borderStrong,
  },
  thumbOn: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.onPrimary,
  },
}));
