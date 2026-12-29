// Design token contract (C6). Shapes are fixed; color values are built from `palette`.

import { palette, type Brand } from './palette';
import type { Shapes } from './shapes';

export type ColorTokens = {
  /** Ink: black in the light, white in the dark. Buttons and whatever is chosen or on. */
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  /** The colour of the brand, for small things: a dot, a drawing, the logo. */
  accent: string;
  /** The second colour of the logo. Decoration only. */
  spark: string;
  /** The brand colour as text or as a thin icon, on the page and on what lies on it. */
  link: string;
  /** A large dark card, dark in both themes. */
  hero: string;
  /** The corner of a hero where the light falls, and the opposite one. For `heroGradient`. */
  heroFrom: string;
  heroTo: string;
  onHero: string;
  secondary: string;
  onSecondary: string;
  /** The page. */
  background: string;
  onBackground: string;
  /** What lies on the page: rows, cards, fields, sheets. Always lighter than the page. */
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  textPrimary: string;
  textSecondary: string;
  textDisabled: string;
  textInverse: string;
  border: string;
  borderStrong: string;
  divider: string;
  focus: string;
  success: string;
  onSuccess: string;
  warning: string;
  onWarning: string;
  error: string;
  onError: string;
  info: string;
  onInfo: string;
  overlay: string;
  skeletonBase: string;
  skeletonHighlight: string;
};

export type SpacingKey =
  'none' | 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'gutter' | 'xl' | 'xxl' | 'xxxl';
export const spacing: Record<SpacingKey, number> = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  /** From the edge of the screen to the content, and inside a field. */
  gutter: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export type RadiusKey = 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
export const radii: Record<RadiusKey, number> = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
};

export type TypographyVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'title'
  | 'body'
  | 'bodyMedium'
  | 'bodyStrong'
  | 'bodySmall'
  | 'label'
  | 'caption'
  | 'button';

export type TypographyStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700';
  letterSpacing: number;
};

export type ShadowKey = 'none' | 'sm' | 'md' | 'lg';
export type ZIndexKey = 'base' | 'dropdown' | 'sticky' | 'modal' | 'toast';

export type ThemeMode = 'light' | 'dark';
export const PALETTE_NAMES = ['default', 'sapphire', 'amber', 'orchid'] as const;
// @tempo-feature:remote-themes:start
/** Places for palettes that only the server knows. Unistyles cannot register a theme later. */
export const SPARE_PALETTES = ['extra1', 'extra2', 'extra3'] as const;
// @tempo-feature:remote-themes:end
export type PaletteName =
  | (typeof SPARE_PALETTES)[number] // @tempo-feature:remote-themes
  | (typeof PALETTE_NAMES)[number];
/** Every palette that Unistyles knows, also those that nobody can choose yet. */
export const REGISTERED_PALETTES: readonly PaletteName[] = [
  ...PALETTE_NAMES,
  ...SPARE_PALETTES, // @tempo-feature:remote-themes
];

export type AppTheme = {
  /** The light or dark half of the theme; each palette has both. */
  name: ThemeMode;
  /** Which brand palette the colours come from. */
  paletteName: PaletteName;
  colors: ColorTokens;
  /** Raw primitives for component variants only (amendment 49); use `colors` first. */
  palette: typeof palette;
  spacing: typeof spacing;
  /** Sizes for what has no role of its own. Use `shapes` first. */
  radii: typeof radii;
  /** Corners by role. */
  shapes: Shapes;
  typography: Record<TypographyVariant, TypographyStyle>;
  // RN 0.76+ supports the CSS-like boxShadow string on both platforms.
  shadows: Record<ShadowKey, { boxShadow: string }>;
  zIndex: Record<ZIndexKey, number>;
};

// Unistyles requires the first breakpoint to be 0.
export const breakpoints = { xs: 0, sm: 360, md: 600, lg: 900, xl: 1200 } as const;

// ---------------------------------------------------------------------------
// Values (WS9b PR B). Shapes above are the C6 contract; do not change them.
// Every value is a `palette` reference (no raw hex). Every `on*` token is the foreground for its
// paired container and is verified >= 4.5:1 by tokens.test.ts.
// ---------------------------------------------------------------------------

export const lightColors: ColorTokens = {
  primary: palette.gray[1000],
  onPrimary: palette.white,
  primaryContainer: palette.gray[200],
  onPrimaryContainer: palette.gray[1000],
  accent: palette.sa[600],
  spark: palette.gold[500],
  link: palette.sa[700],
  hero: palette.gray[1000],
  heroFrom: palette.hero.light[0],
  heroTo: palette.hero.light[1],
  onHero: palette.white,
  secondary: palette.lavender[600],
  onSecondary: palette.white,
  background: palette.gray[50],
  onBackground: palette.gray[1000],
  surface: palette.white,
  onSurface: palette.gray[1000],
  surfaceVariant: palette.gray[200],
  onSurfaceVariant: palette.gray[600],
  textPrimary: palette.gray[1000],
  textSecondary: palette.gray[600],
  textDisabled: palette.gray[400], // exempt from AA (disabled state)
  textInverse: palette.white, // text on primary/dark fills
  border: palette.gray[300],
  borderStrong: palette.gray[500],
  divider: palette.gray[100],
  focus: palette.gray[1000], // ring of a field in use
  success: palette.success[700], // AA: white on success600 is only 3.9:1, so one step darker
  onSuccess: palette.white,
  warning: palette.warning[600],
  onWarning: palette.gray[1000],
  error: palette.error[700], // as text on the page too, where 600 is only 4.4:1
  onError: palette.white,
  info: palette.info[600], // white passes AA at 4.57:1
  onInfo: palette.white,
  overlay: 'rgba(14, 14, 16, 0.4)', // modal scrim
  skeletonBase: palette.gray[200],
  skeletonHighlight: palette.gray[50],
};

export const darkColors: ColorTokens = {
  primary: palette.white,
  onPrimary: palette.gray[1000],
  primaryContainer: palette.gray[800],
  onPrimaryContainer: palette.white,
  accent: palette.sa[400],
  spark: palette.gold[500],
  link: palette.sa[400],
  hero: palette.gray[850],
  heroFrom: palette.hero.dark[0],
  heroTo: palette.hero.dark[1],
  onHero: palette.white,
  secondary: palette.lavender[400],
  onSecondary: palette.gray[950],
  background: palette.gray[950],
  onBackground: palette.white,
  surface: palette.gray[900],
  onSurface: palette.white,
  surfaceVariant: palette.gray[800],
  onSurfaceVariant: palette.gray[400],
  textPrimary: palette.white,
  textSecondary: palette.gray[400],
  textDisabled: palette.gray[600],
  textInverse: palette.gray[1000],
  border: palette.gray[700],
  borderStrong: palette.gray[400],
  divider: palette.gray[800],
  focus: palette.white,
  success: palette.success[400],
  onSuccess: palette.gray[950],
  warning: palette.warning[400],
  onWarning: palette.gray[950],
  error: palette.error[400],
  onError: palette.gray[950],
  info: palette.info[400],
  onInfo: palette.gray[950],
  overlay: 'rgba(0, 0, 0, 0.6)',
  skeletonBase: palette.gray[800],
  skeletonHighlight: palette.gray[700],
};

/** A brand palette: the colours above with its own ink, accent and hero. The page stays neutral. */
export const brandColors = ({ ink, spark, light, dark }: Brand): Record<ThemeMode, ColorTokens> => ({
    light: {
      ...lightColors,
      primary: ink,
      primaryContainer: light.container,
      onPrimaryContainer: ink,
      accent: light.accent,
      spark,
      link: light.link,
      hero: ink,
      heroFrom: light.heroFrom,
      heroTo: light.heroTo,
      onBackground: ink,
      onSurface: ink,
      textPrimary: ink,
      focus: ink,
    },
    dark: {
      ...darkColors,
      onPrimary: ink,
      primaryContainer: dark.container,
      accent: dark.accent,
      spark,
      link: dark.accent,
      hero: dark.hero,
      heroFrom: dark.heroFrom,
      heroTo: dark.heroTo,
      textInverse: ink,
    },
  });

/** Colour tokens of every palette, light and dark. `default` is the Saudi (DGA) palette. */
export const paletteColors: Record<PaletteName, Record<ThemeMode, ColorTokens>> = {
  default: { light: lightColors, dark: darkColors },
  sapphire: brandColors(palette.brands.sapphire),
  amber: brandColors(palette.brands.amber),
  orchid: brandColors(palette.brands.orchid),
  // @tempo-feature:remote-themes:start
  // The server fills them. Until then nobody can choose them.
  extra1: { light: lightColors, dark: darkColors },
  extra2: { light: lightColors, dark: darkColors },
  extra3: { light: lightColors, dark: darkColors },
  // @tempo-feature:remote-themes:end
};

/** Raw type scale (design px). `fontSize`/`lineHeight` are run through `fontPx` in themes.ts. */
export const typeScale: Record<
  TypographyVariant,
  { fontSize: number; lineHeight: number; fontWeight: TypographyStyle['fontWeight'] }
> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '600' },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: '600' },
  h2: { fontSize: 24, lineHeight: 30, fontWeight: '600' },
  h3: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  title: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  bodyMedium: { fontSize: 16, lineHeight: 24, fontWeight: '500' },
  bodyStrong: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  bodySmall: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  button: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
};

/** Elevation as RN 0.76+ `boxShadow` strings, identical on both platforms. */
export const shadows: Record<ShadowKey, { boxShadow: string }> = {
  none: { boxShadow: '0 0 0 0 rgba(0, 0, 0, 0)' },
  sm: { boxShadow: '0 1px 2px 0 rgba(14, 14, 16, 0.06)' },
  md: { boxShadow: '0 4px 8px 0 rgba(14, 14, 16, 0.1)' },
  lg: { boxShadow: '0 10px 30px 0 rgba(14, 14, 16, 0.14)' },
};

export const zIndex: Record<ZIndexKey, number> = {
  base: 0,
  dropdown: 100,
  sticky: 200,
  modal: 300,
  toast: 400,
};
