import { Platform } from 'react-native';

import type { AppTheme } from './tokens';

type SelectionColors = Readonly<{
  selectionColor: string;
  cursorColor?: string;
  selectionHandleColor?: string;
}>;

/**
 * Colours of the cursor and of marked text in a `TextInput`. An iPhone makes the marking from the
 * colour of the cursor. Android paints it as it is, so there ink would hide the text.
 */
export function getSelectionColors(
  { colors }: AppTheme,
  platform: string = Platform.OS,
): SelectionColors {
  return platform === 'ios'
    ? { selectionColor: colors.primary }
    : {
        selectionColor: colors.border,
        cursorColor: colors.primary,
        selectionHandleColor: colors.primary,
      };
}
