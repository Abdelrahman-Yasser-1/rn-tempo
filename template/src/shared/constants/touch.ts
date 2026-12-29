import { Platform, type Insets } from 'react-native';

/** Smallest touch target in points: 44 for Apple, 48 for Material. */
export const minTouchTargetFor = (platform: string): number => (platform === 'ios' ? 44 : 48);

export const MIN_TOUCH_TARGET = minTouchTargetFor(Platform.OS);

/** Side of a round button with an icon, on both platforms. */
export const ROUND_BUTTON = 48;

/** Height of a header with one line of text: a round button with some air. */
export const HEADER_MIN_HEIGHT = ROUND_BUTTON + 12;

/** Smallest height of a row in a list. */
export const ROW_HEIGHT = 56;

/** Extends small controls so their hit area reaches the minimum touch target. */
export const HIT_SLOP: Insets = { top: 8, bottom: 8, left: 8, right: 8 };

/** Extends one line of body text (22 points tall) to the minimum touch target. */
export const TEXT_HIT_SLOP: Insets = { top: 11, bottom: 11, left: 8, right: 8 };

/** Slop for chips, which are 44 high and stand close together. */
export const CHIP_HIT_SLOP: Insets = { top: 4, bottom: 4, left: 4, right: 4 };
