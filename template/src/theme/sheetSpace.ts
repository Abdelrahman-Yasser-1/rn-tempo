import { Platform } from 'react-native';

/** Between a sheet and the edges of the screen. */
export const SHEET_EDGE = 8;

/**
 * Below the sheet: the same edge on an iPhone, whose own corners are as round as those of the sheet.
 * On Android the sheet stays above the system's buttons.
 */
export const sheetInset = (insetBottom: number, platform: string = Platform.OS): number =>
  platform === 'ios' ? SHEET_EDGE : Math.max(insetBottom, SHEET_EDGE);

/** Below the content of a sheet, so that nothing lies on the line at the bottom of an iPhone. */
export const sheetPadding = (insetBottom: number, platform: string = Platform.OS): number =>
  Math.max(insetBottom - sheetInset(insetBottom, platform), 0);
