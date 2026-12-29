import { fieldFrame } from './fieldFrame';
import { contrast } from './testContrast';
import { appThemes } from './themes';

describe.each(Object.entries(appThemes))('fieldFrame (%s)', (_name, theme) => {
  const { idle, inUse, invalid, inert } = fieldFrame(theme);

  test('the text stays where it is when the ring appears', () => {
    const start = ({ borderWidth, paddingHorizontal }: typeof idle | typeof inUse) =>
      borderWidth + paddingHorizontal;

    expect(start(inUse)).toBe(start(idle));
    expect(start(invalid)).toBe(start(idle));
  });

  test('AC-2: a field in use and a wrong one can be told from the page and from their fill', () => {
    for (const { borderColor } of [inUse, invalid]) {
      expect(contrast(borderColor, theme.colors.background)).toBeGreaterThanOrEqual(3);
      expect(contrast(borderColor, idle.backgroundColor)).toBeGreaterThanOrEqual(3);
    }
  });

  test('AC-2: text can be read on a field that is read-only', () => {
    expect(contrast(theme.colors.textPrimary, inert.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });
});
