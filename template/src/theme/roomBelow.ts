import { Platform } from 'react-native';

/** In parts of the font size. */
const ROOM = 0.1;

type Room = Readonly<{ paddingBottom?: number; marginBottom?: number }>;

/**
 * iOS draws a text into a picture as big as its box, and the dots of the deepest letters, such as the
 * ya in شيء, hang below the last line. This adds room for them, and takes the same room back from the
 * layout, so nothing moves. Android needs only `overflow: 'visible'`.
 */
export function withRoomBelow<Style extends Readonly<{ fontSize: number }>>(
  typography: Style,
  platform: typeof Platform.OS = Platform.OS,
): Style & Room {
  if (platform !== 'ios') {
    return typography;
  }
  const room = Math.ceil(typography.fontSize * ROOM);
  return { ...typography, paddingBottom: room, marginBottom: -room };
}
