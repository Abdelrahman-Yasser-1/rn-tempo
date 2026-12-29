import { I18nManager, Platform } from 'react-native';

import { palette } from './palette';
import { fontPx } from './scaling';
import { shapes } from './shapes';
import {
  PALETTE_NAMES,
  paletteColors,
  REGISTERED_PALETTES,
  radii,
  shadows,
  spacing,
  typeScale,
  zIndex,
  type AppTheme,
  type ColorTokens,
  type PaletteName,
  type ThemeMode,
  type TypographyStyle,
  type TypographyVariant,
} from './tokens';

type FontWeight = TypographyStyle['fontWeight'];

// One family string per weight, equal to the font file name and PostScript name, so the same value
// works on iOS (resolved by font name) and Android (resolved by assets/fonts/<name>.ttf). IBM names
// the Medium and SemiBold PostScript names "Medm" and "SmBld". iOS keeps the semantic `fontWeight`
// (it only picks within the matched face). Android gets '400': it applies `fontWeight` on top of a
// custom family, and a non-400 weight there makes text measure narrower than it draws, so Arabic
// labels such as "كلمة المرور" were clipped to their first word. The family already is the weight.
const FONT_FAMILY: Record<FontWeight, string> = {
  '400': 'IBMPlexSansArabic',
  '500': 'IBMPlexSansArabic-Medm',
  '600': 'IBMPlexSansArabic-SmBld',
  '700': 'IBMPlexSansArabic-Bold',
};

const fontFamilyFor = (weight: FontWeight): string => FONT_FAMILY[weight];

/** Text sizes the user can pick (Settings > Text size), as multipliers of the design sizes. */
export const FONT_SCALES = [0.9, 1, 1.15, 1.3] as const;
export type FontScale = (typeof FONT_SCALES)[number];
export const DEFAULT_FONT_SCALE: FontScale = 1;

/** Narrows a stored value (MMKV string or number) to a known scale; anything else is `undefined`. */
export const parseFontScale = (value: unknown): FontScale | undefined => {
  const candidate = typeof value === 'string' ? Number(value) : value;
  return FONT_SCALES.find((scale) => scale === candidate);
};

/** Arabic reaches higher and lower than Latin. In font sizes, measured on the texts of the app. */
const ARABIC_LINE = 1.5;

/** Large titles are set a little tighter, as in the systems' own. In font sizes. */
const TITLE_SPACING = -0.02;
const TITLE_FROM = 24;

/**
 * The type scale for a user font scale: `fontPx(base)` (the device-width cap) times `userScale`.
 * The OS font scale is applied on top by React Native, capped by `maxFontSizeMultiplier` (1.5).
 * Arabic gets higher lines, and no spacing, which would tear its joined letters apart. The app restarts when the direction changes, so a plain read is enough.
 */
export const buildTypography = (
  userScale: number = DEFAULT_FONT_SCALE,
  isArabic: boolean = I18nManager.isRTL,
): Record<TypographyVariant, TypographyStyle> =>
  Object.fromEntries(
    (Object.keys(typeScale) as TypographyVariant[]).map((variant) => {
      const { fontWeight, ...design } = typeScale[variant];
      const fontSize = Math.round(fontPx(design.fontSize) * userScale);
      const lineHeight = Math.round(fontPx(design.lineHeight) * userScale);
      const style: TypographyStyle = {
        fontFamily: fontFamilyFor(fontWeight),
        fontSize,
        lineHeight: isArabic
          ? Math.max(lineHeight, Math.round(fontSize * ARABIC_LINE))
          : lineHeight,
        fontWeight: Platform.OS === 'android' ? '400' : fontWeight,
        letterSpacing: !isArabic && design.fontSize >= TITLE_FROM ? fontSize * TITLE_SPACING : 0,
      };
      return [variant, style];
    }),
  ) as Record<TypographyVariant, TypographyStyle>;

const createTheme = (name: ThemeMode, paletteName: PaletteName, colors: ColorTokens): AppTheme => ({
  name,
  paletteName,
  colors,
  palette,
  spacing,
  radii,
  shapes,
  typography: buildTypography(),
  shadows,
  zIndex,
});

export const lightTheme = createTheme('light', 'default', paletteColors.default.light);
export const darkTheme = createTheme('dark', 'default', paletteColors.default.dark);

/** Unistyles theme names: `light` and `dark` (default palette, required for adaptive themes), then one pair per brand. */
export type ThemeKey = 'light' | 'dark' | `${Exclude<PaletteName, 'default'>}${'Light' | 'Dark'}`;

/** The Unistyles theme name for a palette and mode. */
export const themeKey = (paletteName: PaletteName, mode: ThemeMode): ThemeKey => {
  if (paletteName === 'default') {
    return mode;
  }
  return mode === 'light' ? `${paletteName}Light` : `${paletteName}Dark`;
};

/** The themes of the app itself: each palette in light and dark. */
export const THEME_KEYS: readonly ThemeKey[] = PALETTE_NAMES.flatMap((paletteName) => [
  themeKey(paletteName, 'light'),
  themeKey(paletteName, 'dark'),
]);

/** Every registered theme, by Unistyles name. */
export const appThemes: Record<ThemeKey, AppTheme> = Object.fromEntries(
  REGISTERED_PALETTES.flatMap((paletteName) =>
    (['light', 'dark'] as const).map((mode) => [
      themeKey(paletteName, mode),
      createTheme(mode, paletteName, paletteColors[paletteName][mode]),
    ]),
  ),
) as Record<ThemeKey, AppTheme>;
