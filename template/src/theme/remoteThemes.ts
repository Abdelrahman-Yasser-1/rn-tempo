import { UnistylesRuntime } from 'react-native-unistyles';
import { create } from 'zustand';

import { contrast } from './contrast';
import { palette as primitives, type Brand } from './palette';
import { themeKey } from './themes';
import {
  brandColors,
  PALETTE_NAMES,
  paletteColors,
  SPARE_PALETTES,
  type ColorTokens,
  type PaletteName,
} from './tokens';

/** A theme of the server. The id of a palette of the app changes that one, another id adds one. */
export type RemoteTheme = Brand & {
  id: string;
  /** By language code. */
  name: { en: string; [language: string]: string };
};

type Shown = Readonly<{ palette: PaletteName; theme: RemoteTheme }>;

const useShownStore = create<{ shown: readonly Shown[] }>(() => ({ shown: [] }));

/** Text needs 4.5:1, a drawing 3:1. `tokens.test.ts` asks the same of the palettes of the app. */
// Mirror these checks in server/api/src/contract/admin/theme-contrast.ts.
const PAIRS: readonly (readonly [keyof ColorTokens, keyof ColorTokens, number])[] = [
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

const unreadable = (brand: Brand): string[] => {
  const colors = brandColors(brand);
  // The pressed onColor button uses gray[300] in both modes (buttonVariants.ts).
  return (['light', 'dark'] as const).flatMap((mode) => [
    ...(contrast(colors[mode].hero, primitives.gray[300]) < 4.5
      ? [`${mode}: hero cannot be read on a pressed button`]
      : []),
    ...PAIRS.filter(
      ([front, back, least]) => contrast(colors[mode][front], colors[mode][back]) < least,
    ).map(([front, back]) => `${mode}: ${front} cannot be read on ${back}`),
  ]);
};

/** Gives a palette other colours, or its own again. The rest of the theme stays, such as the text size. */
const paint = (name: PaletteName, brand: Brand | undefined): void => {
  const colors = brand ? brandColors(brand) : paletteColors[name];
  for (const mode of ['light', 'dark'] as const) {
    UnistylesRuntime.updateTheme(themeKey(name, mode), (current) => ({
      ...current,
      colors: colors[mode],
    }));
  }
};

/**
 * Shows these themes, and no others of the server. Returns why it left some out.
 * Call it while the splash covers the app: colours must not change in front of a person.
 */
export function showRemoteThemes(themes: readonly RemoteTheme[]): string[] {
  const problems: string[] = [];
  const spare: PaletteName[] = [...SPARE_PALETTES];
  const shown = themes.flatMap((theme): Shown[] => {
    const wrong = unreadable(theme);
    if (wrong.length > 0) {
      problems.push(`${theme.id}: ${wrong.join(', ')}`);
      return [];
    }
    const palette = PALETTE_NAMES.find((name) => name === theme.id) ?? spare.shift();
    if (palette === undefined) {
      problems.push(`${theme.id}: there is no place for another theme`);
      return [];
    }
    return [{ palette, theme }];
  });

  for (const { palette } of useShownStore.getState().shown) {
    if (!shown.some((next) => next.palette === palette)) {
      paint(palette, undefined);
    }
  }
  for (const { palette, theme } of shown) {
    paint(palette, theme);
  }
  useShownStore.setState({ shown });
  return problems;
}

/** The palette of a stored id. A theme that the server took away has none. */
export function paletteOfId(id: string | undefined): PaletteName | undefined {
  const { shown } = useShownStore.getState();
  return (
    shown.find(({ theme }) => theme.id === id)?.palette ?? PALETTE_NAMES.find((name) => name === id)
  );
}

/** What to store for a palette: the place of a theme of the server can change, its id does not. */
export function idOfPalette(palette: PaletteName): string {
  const { shown } = useShownStore.getState();
  return shown.find((next) => next.palette === palette)?.theme.id ?? palette;
}

/** The names of the themes of the server, for the palettes that they change or add. */
export function useRemoteThemeNames(language: string): Partial<Record<PaletteName, string>> {
  const shown = useShownStore((state) => state.shown);
  return Object.fromEntries(
    shown.map(({ palette, theme }) => [palette, theme.name[language] ?? theme.name.en]),
  );
}
