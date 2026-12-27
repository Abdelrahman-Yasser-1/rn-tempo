import { palette } from './palette';

/** Colour of the small shape behind the icon of a row. A white icon on it passes 3:1. */
export const TILE_COLORS = {
  green: palette.sa[600],
  blue: palette.info[600],
  purple: palette.lavender[500],
  orange: palette.warning[600],
  red: palette.error[600],
  gray: palette.gray[500],
} as const;

export type TileTone = keyof typeof TILE_COLORS;
