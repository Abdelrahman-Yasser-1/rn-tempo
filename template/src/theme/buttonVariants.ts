// Button and IconButton variant colours (WS9b PR D), shared by both components. Semantic tokens
// first; `theme.palette` only where no semantic token exists (pressed fills, tints of danger).

import type { AppTheme } from './tokens';

export type ButtonVariant =
  | 'primary'
  | 'neutral'
  | 'secondary'
  | 'outline'
  | 'onColor'
  | 'outlineOnColor'
  | 'subtle'
  | 'ghost'
  | 'danger'
  | 'dangerOutline'
  | 'dangerSubtle'
  | 'dangerGhost'
  | 'link';

/**
 * Foreground (label, icon, spinner) colour for each variant in the given theme. Most variants use
 * a semantic token; the tinted and danger-on-tint ones use a palette step so the pair stays at
 * WCAG AA (4.5:1) on both the resting and the pressed fill (checked in `buttonVariants.test.ts`).
 */
export function getButtonContentColor(theme: AppTheme, variant: ButtonVariant): string {
  const { colors, palette } = theme;
  const isDark = theme.name === 'dark';
  // `error` / `primary` on their own tints fall below 4.5:1, so step along the palette instead.
  const onErrorTint = isDark ? palette.error[300] : palette.error[700];
  switch (variant) {
    case 'primary':
      return colors.onPrimary;
    case 'onColor':
      return colors.hero;
    case 'outlineOnColor':
      return colors.onHero;
    case 'neutral':
      return colors.textInverse;
    case 'secondary':
    case 'outline':
    case 'subtle':
      return colors.textPrimary;
    case 'ghost':
      return colors.textSecondary;
    case 'link':
      return colors.link;
    case 'danger':
      return colors.onError;
    case 'dangerOutline':
    case 'dangerSubtle':
    case 'dangerGhost':
      return onErrorTint;
  }
}

export type ButtonVariantColors = {
  background: string;
  pressedBackground: string;
  border: string;
  disabledBackground: string;
  disabledBorder: string;
};

const CLEAR = 'transparent';

/** Fill, border and pressed/disabled fills for each variant in the given theme. */
export function getButtonVariantColors(
  theme: AppTheme,
): Record<ButtonVariant, ButtonVariantColors> {
  const { colors, palette } = theme;
  const isDark = theme.name === 'dark';
  // Ink cannot get darker, so a pressed button gets a step closer to grey.
  const pressedInk = isDark ? palette.gray[300] : palette.gray[700];
  const pressedError = isDark ? palette.error[300] : palette.error[800];
  // Dark tints use error900/950 so error300 text keeps 4.5:1 (error800 gave 4.46:1 at best).
  const dangerTint = isDark ? palette.error[900] : palette.error[50];
  const dangerPressedTint = isDark ? palette.error[950] : palette.error[100];

  const solid = (background: string, pressedBackground: string): ButtonVariantColors => ({
    background,
    pressedBackground,
    border: CLEAR,
    disabledBackground: colors.surfaceVariant,
    disabledBorder: CLEAR,
  });
  const bare = (pressedBackground: string, border: string = CLEAR): ButtonVariantColors => ({
    background: CLEAR,
    pressedBackground,
    border,
    disabledBackground: CLEAR,
    disabledBorder: border === CLEAR ? CLEAR : colors.border,
  });

  return {
    primary: solid(colors.primary, pressedInk),
    neutral: solid(colors.textPrimary, pressedInk),
    secondary: solid(colors.surfaceVariant, colors.border),
    // Filled, so that it stands out on the grey page.
    outline: { ...bare(colors.surfaceVariant, colors.divider), background: colors.surface },
    // White on a hero, which is dark in both themes.
    onColor: solid(colors.onHero, palette.gray[300]),
    outlineOnColor: bare(palette.gray[700], colors.onHero),
    subtle: bare(colors.surfaceVariant),
    ghost: bare(colors.surfaceVariant),
    danger: solid(colors.error, pressedError),
    dangerOutline: bare(dangerPressedTint, colors.error),
    dangerSubtle: solid(dangerTint, dangerPressedTint),
    // On the page the paler tint of the light theme cannot be seen.
    dangerGhost: bare(isDark ? dangerTint : dangerPressedTint),
    link: bare(CLEAR),
  };
}

type VariantColor = keyof ButtonVariantColors;

/**
 * One style for each variant, from the named colours. Call it inside the style that uses it, with
 * `theme`: Unistyles repaints only the styles in which it finds the theme.
 */
export function buttonVariantStyles<TStyle>(
  theme: AppTheme,
  toStyle: (colors: Record<VariantColor, string>) => TStyle,
): Record<ButtonVariant, TStyle> {
  const variants = getButtonVariantColors(theme);
  return Object.fromEntries(
    Object.entries(variants).map(([variant, colors]) => [variant, toStyle(colors)]),
  ) as Record<ButtonVariant, TStyle>;
}
