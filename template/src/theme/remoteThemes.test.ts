import { renderHook } from '@testing-library/react-native';
import { UnistylesRuntime } from 'react-native-unistyles';

import { palette } from './palette';
import {
  idOfPalette,
  paletteOfId,
  showRemoteThemes,
  useRemoteThemeNames,
  type RemoteTheme,
} from './remoteThemes';
import { appThemes } from './themes';

const theme = (id: string, brand: keyof typeof palette.brands = 'orchid'): RemoteTheme => ({
  id,
  name: { en: `${id} en`, ar: `${id} ar` },
  ...palette.brands[brand],
});

/** The accent that each changed theme got last. */
const accents = new Map<string, string>();
const changeTheme = jest
  .spyOn(UnistylesRuntime, 'updateTheme')
  .mockImplementation((key, change) => {
    accents.set(key, change(appThemes[key]).colors.accent);
  });
const names = async (language: string) =>
  (await renderHook(() => useRemoteThemeNames(language))).result.current;

beforeEach(() => {
  showRemoteThemes([]);
  accents.clear();
  changeTheme.mockClear();
});

test('AC-16: changes nothing without themes of the server', async () => {
  expect(showRemoteThemes([])).toEqual([]);

  expect(changeTheme).not.toHaveBeenCalled();
  expect(await names('en')).toEqual({});
  expect(idOfPalette('amber')).toBe('amber');
  expect(paletteOfId('amber')).toBe('amber');
});

test('AC-13: changes a theme of the app and its name, in light and dark', async () => {
  showRemoteThemes([theme('amber', 'sapphire')]);

  const { light, dark } = palette.brands.sapphire;
  expect(Object.fromEntries(accents)).toEqual({ amberLight: light.accent, amberDark: dark.accent });
  expect(await names('en')).toEqual({ amber: 'amber en' });
});

test('AC-13: adds a theme, with its name in each language and English for the others', async () => {
  showRemoteThemes([theme('rose')]);

  expect([...accents.keys()]).toEqual(['extra1Light', 'extra1Dark']);
  expect(await names('ar')).toEqual({ extra1: 'rose ar' });
  expect(await names('de')).toEqual({ extra1: 'rose en' });
});

test('AC-13: keeps the text size that the person chose', () => {
  const typography = { ...appThemes.light.typography };
  showRemoteThemes([theme('rose')]);

  const change = changeTheme.mock.calls[0]?.[1];
  expect(change?.({ ...appThemes.light, typography }).typography).toBe(typography);
});

test('has room for three new themes, and says so', async () => {
  const problems = showRemoteThemes(['a', 'b', 'c', 'd'].map((id) => theme(id)));

  expect(Object.values(await names('en'))).toEqual(['a en', 'b en', 'c en']);
  expect(problems).toEqual(['d: there is no place for another theme']);
});

test('AC-14: leaves out a theme that cannot be read, and only that one', async () => {
  const good = theme('rose');
  const paleLink = { ...theme('pale'), light: { ...good.light, link: '#f0e0f0' } };
  const paleHero = { ...theme('snow'), dark: { ...good.dark, heroFrom: '#ffeeff' } };

  const problems = showRemoteThemes([paleLink, paleHero, good]);

  expect(problems).toEqual([
    expect.stringMatching(/^pale: light: link cannot be read on background/),
    expect.stringMatching(/^snow: dark: onHero cannot be read on heroFrom/),
  ]);
  expect(await names('en')).toEqual({ extra1: 'rose en' });
});

test('AC-15: finds the chosen theme when it got another place', () => {
  showRemoteThemes([theme('rose'), theme('mint')]);
  expect(idOfPalette('extra2')).toBe('mint');

  showRemoteThemes([theme('mint')]);

  expect(paletteOfId('mint')).toBe('extra1');
});

test('AC-15: a theme that is gone has its own colours again, and no palette', async () => {
  showRemoteThemes([theme('rose'), theme('amber', 'sapphire')]);

  showRemoteThemes([]);

  expect(accents.get('amberLight')).toBe(palette.brands.amber.light.accent);
  expect(await names('en')).toEqual({});
  expect(paletteOfId('rose')).toBeUndefined();
});

test('AC-14: protects the selected country dial code', () => {
  const good = theme('rose');
  for (const mode of ['light', 'dark'] as const) {
    const container = mode === 'light' ? '#aaaabb' : '#666666';
    expect(showRemoteThemes([{ ...good, [mode]: { ...good[mode], container } }])).toEqual([
      expect.stringContaining(mode + ': textSecondary cannot be read on primaryContainer'),
    ]);
  }
});
test('AC-14: checks the spark against the gradient end', () => {
  const good = theme('rose');
  expect(
    showRemoteThemes([{ ...good, spark: '#999999', dark: { ...good.dark, heroTo: '#555555' } }]),
  ).toEqual([expect.stringContaining('spark cannot be read on heroTo')]);
});

test('AC-14: dark onColor text stays readable while pressed', () => {
  const good = theme('rose');
  expect(
    showRemoteThemes([{ ...good, dark: { ...good.dark, hero: '#666666', accent: '#ffffff' } }]),
  ).toEqual([expect.stringContaining('dark: hero cannot be read on a pressed button')]);
});
