import { fontPx } from './scaling';
import { buildTypography, DEFAULT_FONT_SCALE, FONT_SCALES, parseFontScale } from './themes';
import { typeScale, type TypographyVariant } from './tokens';

const VARIANTS = Object.keys(typeScale) as TypographyVariant[];

describe('buildTypography', () => {
  test('AC-F-2: scale 1 is the device-capped design size', () => {
    const typography = buildTypography(1);

    for (const variant of VARIANTS) {
      expect(typography[variant].fontSize).toBe(fontPx(typeScale[variant].fontSize));
      expect(typography[variant].lineHeight).toBe(fontPx(typeScale[variant].lineHeight));
    }
  });

  test('AC-F-2: font and line height are base x userScale, rounded', () => {
    const typography = buildTypography(1.3);

    for (const variant of VARIANTS) {
      expect(typography[variant].fontSize).toBe(
        Math.round(fontPx(typeScale[variant].fontSize) * 1.3),
      );
      expect(typography[variant].lineHeight).toBe(
        Math.round(fontPx(typeScale[variant].lineHeight) * 1.3),
      );
    }
  });

  test('AC-F-1: sizes grow with every step of the scale', () => {
    const sizes = FONT_SCALES.map((scale) => buildTypography(scale).body.fontSize);

    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    expect(new Set(sizes).size).toBe(FONT_SCALES.length);
  });

  test('AC-F-2: line height stays at least the font size at every scale', () => {
    for (const scale of FONT_SCALES) {
      const typography = buildTypography(scale);
      for (const variant of VARIANTS) {
        expect(typography[variant].lineHeight).toBeGreaterThanOrEqual(typography[variant].fontSize);
      }
    }
  });

  // Nine in ten Arabic texts of the app reach 0.93 above and 0.46 below the line, in font sizes.
  test.each(FONT_SCALES)('AC-12: Arabic lines do not touch at scale %s', (scale) => {
    const typography = buildTypography(scale, true);

    for (const variant of VARIANTS) {
      const { fontSize, lineHeight } = typography[variant];
      expect(lineHeight / fontSize).toBeGreaterThanOrEqual(1.45);
    }
  });

  test('AC-12: letters stay the same size, and other languages keep their lines', () => {
    const arabic = buildTypography(1, true);
    const other = buildTypography(1, false);

    for (const variant of VARIANTS) {
      expect(arabic[variant].fontSize).toBe(other[variant].fontSize);
      expect(other[variant].lineHeight).toBe(fontPx(typeScale[variant].lineHeight));
    }
  });

  test('large Latin titles are set tighter, Arabic letters never', () => {
    const latin = buildTypography(1, false);

    expect(latin.display.letterSpacing).toBeLessThan(0);
    expect(latin.h2.letterSpacing).toBeLessThan(0);
    expect(latin.h3.letterSpacing).toBe(0);
    expect(latin.body.letterSpacing).toBe(0);
    // A gap would tear joined letters apart.
    for (const { letterSpacing } of Object.values(buildTypography(1, true))) {
      expect(letterSpacing).toBe(0);
    }
  });

  test('the space between letters grows with the text', () => {
    const { display } = buildTypography(1.3, false);

    expect(display.letterSpacing).toBeCloseTo(display.fontSize * -0.02, 1);
  });

  test('defaults to the default scale', () => {
    expect(buildTypography()).toEqual(buildTypography(DEFAULT_FONT_SCALE));
  });
});

describe('parseFontScale', () => {
  test('accepts the four scales as numbers or strings', () => {
    for (const scale of FONT_SCALES) {
      expect(parseFontScale(scale)).toBe(scale);
      expect(parseFontScale(String(scale))).toBe(scale);
    }
  });

  test('rejects anything else', () => {
    for (const value of [undefined, null, '', 'abc', '1.2', 2, 0, NaN]) {
      expect(parseFontScale(value)).toBeUndefined();
    }
  });
});
