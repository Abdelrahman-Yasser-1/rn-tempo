import { Platform, type Insets } from 'react-native';

/** Smallest touch target in points: 44 for Apple, 48 for Material. */
export const minTouchTargetFor = (platform: string): number => (platform === 'ios' ? 44 : 48);

export const MIN_TOUCH_TARGET = minTouchTargetFor(Platform.OS);

/** Height of a header with one line of text: a touch target with some air. */
export const HEADER_MIN_HEIGHT = MIN_TOUCH_TARGET + 12;

/** Extends small controls so their hit area reaches the minimum touch target. */
export const HIT_SLOP: Insets = { top: 8, bottom: 8, left: 8, right: 8 };

/** Extends one line of body text (22 points tall) to the minimum touch target. */
export const TEXT_HIT_SLOP: Insets = { top: 11, bottom: 11, left: 8, right: 8 };

/** Vertical-only slop for chips, whose visible height is below the minimum touch target. */
export const CHIP_HIT_SLOP: Insets = { top: 8, bottom: 8, left: 4, right: 4 };
