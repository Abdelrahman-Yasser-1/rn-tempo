import { withRoomBelow } from './roomBelow';
import { typeScale } from './tokens';

/** How far IBM Plex Sans Arabic says it reaches below the baseline, and how far its deepest letter does. */
const FONT_DESCENT = 0.415;
const DEEPEST_LETTER = 0.506;

describe('withRoomBelow', () => {
  it('leaves room for the dots of a last line on iOS, and takes it back from the layout', () => {
    expect(withRoomBelow({ fontSize: 16, lineHeight: 22 }, 'ios')).toEqual({
      fontSize: 16,
      lineHeight: 22,
      paddingBottom: 2,
      marginBottom: -2,
    });
  });

  it('changes nothing on Android, where overflow is enough', () => {
    const typography = { fontSize: 16, lineHeight: 22 };
    expect(withRoomBelow(typography, 'android')).toBe(typography);
  });

  it.each(Object.entries(typeScale))('is enough for the deepest letter in %s', (_, scale) => {
    const { paddingBottom = 0 } = withRoomBelow(scale, 'ios');
    const needed = (DEEPEST_LETTER - FONT_DESCENT) * scale.fontSize;
    expect(paddingBottom).toBeGreaterThanOrEqual(needed);
  });
});
