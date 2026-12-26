import { Platform } from 'react-native';

/**
 * Where the text of an input starts. iOS follows the language of the phone, not the one chosen in the
 * app, so in Arabic on an English iPhone the placeholder stood at the left.
 */
export function inputAlignment(
  isRtl: boolean,
  platform: typeof Platform.OS = Platform.OS,
): Readonly<{ textAlign?: 'right' }> {
  return isRtl && platform === 'ios' ? { textAlign: 'right' } : {};
}
