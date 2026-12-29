import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { palette } from './palette';
import { contrast, luminance } from './testContrast';
import { appThemes, darkTheme, lightTheme } from './themes';
import type * as Themes from './themes';
import {
  darkColors,
  lightColors,
  PALETTE_NAMES,
  paletteColors,
  type ColorTokens,
  type ThemeMode,
} from './tokens';

const TEXT_PAIRS: [foreground: keyof ColorTokens, background: keyof ColorTokens][] = [
  ['onPrimary', 'primary'],
  ['onPrimaryContainer', 'primaryContainer'],
  ['onSecondary', 'secondary'],
  ['onBackground', 'background'],
  ['onSurface', 'surface'],
  ['onSurfaceVariant', 'surfaceVariant'],
  ['textPrimary', 'background'],
  ['textPrimary', 'surface'],
  ['textSecondary', 'background'],
  ['textSecondary', 'surface'],
  ['link', 'background'],
  ['link', 'surface'],
  ['onSuccess', 'success'],
  ['onWarning', 'warning'],
  ['onError', 'error'],
  ['onInfo', 'info'],
  ['onHero', 'hero'],
  ['onHero', 'heroFrom'],
  ['onHero', 'heroTo'],
  ['textSecondary', 'surfaceVariant'],
  ['error', 'background'],
  ['error', 'surface'],
];

// AC-T-3: every palette variant (default, sapphire, amber and orchid, each light and dark).
const VARIANTS = Object.entries(appThemes).map(
  ([key, theme]) => [key, theme.colors] as [string, ColorTokens],
);

describe('theme variants', () => {
  test('cover default plus three brand palettes in both modes', () => {
    expect(VARIANTS.map(([key]) => key)).toEqual([
      'light',
      'dark',
      'sapphireLight',
      'sapphireDark',
      'amberLight',
      'amberDark',
      'orchidLight',
      'orchidDark',
    ]);
  });

  test('every variant defines every color token', () => {
    const tokens = new Set(Object.keys(lightColors));
    for (const [, colors] of VARIANTS) {
      expect(new Set(Object.keys(colors))).toEqual(tokens);
    }
  });
});

describe('palettes', () => {
  test.each(['light', 'dark'] as const)(
    'AC-11: share the page and what lies on it (%s)',
    (mode) => {
      for (const name of PALETTE_NAMES) {
        const changed = (Object.keys(lightColors) as (keyof ColorTokens)[]).filter(
          (token) => paletteColors[name][mode][token] !== paletteColors.default[mode][token],
        );
        expect(new Set(changed)).toEqual(new Set(name === 'default' ? [] : BRAND_TOKENS[mode]));
      }
    },
  );

  test.each(['accent', 'hero', 'primaryContainer'] as const)(
    'AC-11: each one has a color of its own for %s',
    (token) => {
      for (const mode of ['light', 'dark'] as const) {
        const colors = PALETTE_NAMES.map((name) => paletteColors[name][mode][token]);
        expect(new Set(colors).size).toBe(PALETTE_NAMES.length);
      }
    },
  );
});

// Non-text UI (large text and graphics): 3:1.
const UI_PAIRS: [foreground: keyof ColorTokens, background: keyof ColorTokens][] = [
  // border is decorative. Enabled control boundaries use borderStrong.
  ['borderStrong', 'background'],
  ['borderStrong', 'surface'],
  ['borderStrong', 'surfaceVariant'],
  ['focus', 'background'],
  ['focus', 'surface'],
  ['primary', 'background'],
  ['primary', 'surface'],
  ['primary', 'surfaceVariant'],
  ['accent', 'background'],
  ['accent', 'surface'],
  ['accent', 'hero'],
  ['spark', 'hero'],
  ['accent', 'heroTo'],
];

// What a palette may change. Everything else is the same in all of them.
const SHARED_BRAND_TOKENS: (keyof ColorTokens)[] = [
  'accent',
  'link',
  'spark',
  'hero',
  'heroFrom',
  'heroTo',
  'primaryContainer',
];
const BRAND_TOKENS: Record<ThemeMode, (keyof ColorTokens)[]> = {
  // Text and buttons have the ink of the palette.
  light: [
    ...SHARED_BRAND_TOKENS,
    'primary',
    'onPrimaryContainer',
    'onBackground',
    'onSurface',
    'textPrimary',
    'focus',
  ],
  // In the dark, text and buttons are white, and the ink is on the buttons.
  dark: [...SHARED_BRAND_TOKENS, 'onPrimary', 'textInverse'],
};

describe.each(VARIANTS)('%s palette', (_name, colors) => {
  test('AC-2: content is lighter than the page behind it', () => {
    expect(luminance(colors.surface)).toBeGreaterThan(luminance(colors.background));
  });

  test.each(TEXT_PAIRS)('%s on %s meets WCAG AA (4.5:1)', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(4.5);
  });

  test.each(UI_PAIRS)('%s on %s meets 3:1 for UI', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(3);
  });
});

describe('themes', () => {
  test('AC-1: ink is the main colour and the brand is the accent', () => {
    expect(lightTheme.colors).toMatchObject({
      primary: '#151517',
      accent: '#1B8354',
      background: '#F4F4F5',
      hero: '#151517',
    });
    expect(darkTheme.colors).toMatchObject({
      primary: '#FFFFFF',
      accent: '#54C08A',
      background: '#0E0E10',
      hero: '#26262B',
    });
  });

  test('typography follows the type scale', () => {
    expect(lightTheme.typography.body).toMatchObject({ fontWeight: '400' });
    expect(lightTheme.typography.display.fontSize).toBeGreaterThan(
      lightTheme.typography.h1.fontSize,
    );
    expect(lightTheme.name).toBe('light');
    expect(darkTheme.name).toBe('dark');
  });

  test('exposes the palette primitives on the theme', () => {
    expect(lightTheme.palette).toBe(palette);
    expect(darkTheme.palette).toBe(palette);
  });

  test('every typography family is a bundled font file', () => {
    const fontDir = path.join(__dirname, '../assets/fonts');
    for (const style of Object.values(lightTheme.typography)) {
      expect(existsSync(path.join(fontDir, `${style.fontFamily}.ttf`))).toBe(true);
    }
    expect(lightTheme.typography.display.fontFamily).toBe('IBMPlexSansArabic-SmBld');
    expect(lightTheme.typography.body.fontFamily).toBe('IBMPlexSansArabic');
  });

  test('keeps the semantic weight on iOS but leaves the weight to the family on Android', () => {
    expect(lightTheme.typography.display.fontWeight).toBe('600');

    jest.isolateModules(() => {
      jest.doMock('react-native', () => ({
        I18nManager: { isRTL: false },
        Platform: { OS: 'android' },
      }));
      const { lightTheme: androidTheme } = jest.requireActual<typeof Themes>('./themes');
      for (const style of Object.values(androidTheme.typography)) {
        expect(style.fontWeight).toBe('400');
      }
      expect(androidTheme.typography.display.fontFamily).toBe('IBMPlexSansArabic-SmBld');
    });
    jest.dontMock('react-native');
  });
});

describe('token sources', () => {
  const source = readFileSync(path.join(__dirname, 'tokens.ts'), 'utf8');
  const flatten = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : Object.values(value as object).flatMap(flatten);
  const flat = flatten(palette);

  test('tokens.ts holds no raw hex literals', () => {
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  test.each(VARIANTS)('%s opaque colors all come from the palette', (_name, colors) => {
    for (const [token, value] of Object.entries(colors)) {
      if (value.startsWith('rgba')) {
        continue;
      }
      expect([token, flat]).toEqual([token, expect.arrayContaining([value])]);
    }
  });

  test('color values snapshot', () => {
    expect({ light: lightColors, dark: darkColors }).toMatchInlineSnapshot(`
      {
        "dark": {
          "accent": "#54C08A",
          "background": "#0E0E10",
          "border": "#3A3A40",
          "borderStrong": "#A9A9B2",
          "divider": "#2B2B30",
          "error": "#F97066",
          "focus": "#FFFFFF",
          "hero": "#26262B",
          "heroFrom": "#34493F",
          "heroTo": "#1E1E22",
          "info": "#53B1FD",
          "link": "#54C08A",
          "onBackground": "#FFFFFF",
          "onError": "#0E0E10",
          "onHero": "#FFFFFF",
          "onInfo": "#0E0E10",
          "onPrimary": "#151517",
          "onPrimaryContainer": "#FFFFFF",
          "onSecondary": "#0E0E10",
          "onSuccess": "#0E0E10",
          "onSurface": "#FFFFFF",
          "onSurfaceVariant": "#A9A9B2",
          "onWarning": "#0E0E10",
          "overlay": "rgba(0, 0, 0, 0.6)",
          "primary": "#FFFFFF",
          "primaryContainer": "#2B2B30",
          "secondary": "#A57BBA",
          "skeletonBase": "#2B2B30",
          "skeletonHighlight": "#3A3A40",
          "spark": "#F5BD02",
          "success": "#47CD89",
          "surface": "#1A1A1D",
          "surfaceVariant": "#2B2B30",
          "textDisabled": "#5F5F67",
          "textInverse": "#151517",
          "textPrimary": "#FFFFFF",
          "textSecondary": "#A9A9B2",
          "warning": "#FDB022",
        },
        "light": {
          "accent": "#1B8354",
          "background": "#F4F4F5",
          "border": "#D9D9DE",
          "borderStrong": "#74747D",
          "divider": "#ECECEE",
          "error": "#B42318",
          "focus": "#151517",
          "hero": "#151517",
          "heroFrom": "#2C4438",
          "heroTo": "#131315",
          "info": "#1570EF",
          "link": "#166A45",
          "onBackground": "#151517",
          "onError": "#FFFFFF",
          "onHero": "#FFFFFF",
          "onInfo": "#FFFFFF",
          "onPrimary": "#FFFFFF",
          "onPrimaryContainer": "#151517",
          "onSecondary": "#FFFFFF",
          "onSuccess": "#FFFFFF",
          "onSurface": "#151517",
          "onSurfaceVariant": "#5F5F67",
          "onWarning": "#151517",
          "overlay": "rgba(14, 14, 16, 0.4)",
          "primary": "#151517",
          "primaryContainer": "#E9E9EC",
          "secondary": "#6D428F",
          "skeletonBase": "#E9E9EC",
          "skeletonHighlight": "#F4F4F5",
          "spark": "#F5BD02",
          "success": "#067647",
          "surface": "#FFFFFF",
          "surfaceVariant": "#E9E9EC",
          "textDisabled": "#A9A9B2",
          "textInverse": "#FFFFFF",
          "textPrimary": "#151517",
          "textSecondary": "#5F5F67",
          "warning": "#DC6803",
        },
      }
    `);
  });
});
