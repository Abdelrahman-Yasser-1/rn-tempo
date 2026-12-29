import type { z } from 'zod';

import type { ThemeSchema } from '../app-config.ts';

type Theme = z.infer<typeof ThemeSchema>;

// Keep in sync with template/src/theme/{tokens,contrast,remoteThemes}.ts.
// The standalone server and generated app have no shared runtime package.
// How readable one colour is on another (WCAG 2.x).

const channel = (hex: string, offset: number): number => {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance of a `#rrggbb` colour: 0 is black, 1 is white. */
const luminance = (hex: string): number =>
  0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);

/** WCAG contrast ratio between two `#rrggbb` colours. */
const contrast = (a: string, b: string): number => {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
};

function colors({ ink, spark, light, dark }: Theme, mode: 'light' | 'dark') {
  const day = mode === 'light';
  const palette = day ? light : dark;
  return {
    ...palette,
    spark,
    primary: day ? ink : '#FFFFFF',
    onPrimary: day ? '#FFFFFF' : ink,
    primaryContainer: palette.container,
    onPrimaryContainer: day ? ink : '#FFFFFF',
    textPrimary: day ? ink : '#FFFFFF',
    textSecondary: day ? '#5F5F67' : '#A9A9B2',
    border: day ? '#D9D9DE' : '#3A3A40',
    background: day ? '#FCFCFC' : '#0E0E10',
    surface: day ? '#FFFFFF' : '#1A1A1D',
    surfaceVariant: day ? '#E9E9EC' : '#2B2B30',
    link: day ? light.link : dark.accent,
    hero: day ? ink : dark.hero,
    onHero: '#FFFFFF',
  };
}

const PAIRS: readonly (readonly [
  keyof ReturnType<typeof colors>,
  keyof ReturnType<typeof colors>,
  number,
])[] = [
  ['onPrimary', 'primary', 4.5],
  ['onPrimaryContainer', 'primaryContainer', 4.5],
  ['textSecondary', 'primaryContainer', 4.5],
  ['textPrimary', 'border', 4.5],
  ['textPrimary', 'background', 4.5],
  ['textPrimary', 'surface', 4.5],
  ['textPrimary', 'surfaceVariant', 4.5],
  ['link', 'background', 4.5],
  ['link', 'surface', 4.5],
  ['onHero', 'hero', 4.5],
  ['onHero', 'heroFrom', 4.5],
  ['onHero', 'heroTo', 4.5],
  ['primary', 'background', 3],
  ['primary', 'surface', 3],
  ['primary', 'surfaceVariant', 3],
  ['accent', 'background', 3],
  ['accent', 'surface', 3],
  ['accent', 'hero', 3],
  ['accent', 'heroTo', 3],
  ['spark', 'hero', 3],
  ['spark', 'heroFrom', 3],
  ['spark', 'heroTo', 3],
];

export function unreadable(theme: Theme): string[] {
  const problems: string[] = [];
  for (const mode of ['light', 'dark'] as const) {
    const tokens = colors(theme, mode);
    const prefix = theme.id + ': ' + mode + ': ';
    if (contrast(tokens.hero, '#D9D9DE') < 4.5) {
      problems.push(prefix + 'hero cannot be read on a pressed button');
    }
    for (const [front, back, least] of PAIRS) {
      if (contrast(tokens[front], tokens[back]) < least) {
        problems.push(prefix + front + ' cannot be read on ' + back);
      }
    }
  }
  return problems;
}
