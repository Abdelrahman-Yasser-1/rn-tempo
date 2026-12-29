import { renderHook, screen } from '@testing-library/react-native';
import { userEvent } from '@testing-library/react-native'; // @tempo-feature:remote-themes
import { UnistylesRuntime } from 'react-native-unistyles';

import { renderWithProviders } from '@test-utils/renderWithProviders';
import { configureThemePersistence, initTheme, useAppTheme } from '@theme/index';
import { palette, showRemoteThemes } from '@theme/index'; // @tempo-feature:remote-themes

import { ThemeScreen } from './ThemeScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));

beforeEach(() => {
  mockNavigation.navigate.mockClear();
  mockNavigation.goBack.mockClear();
  mockNavigation.reset.mockClear();
});

async function renderTheme() {
  return renderWithProviders(<ThemeScreen />);
}

/** The stored preference as any other screen would read it through the hook. */
async function currentMode() {
  const { result } = await renderHook(() => useAppTheme());
  return result.current.mode;
}

let stored: string | undefined;
let storedPalette: string | undefined;
let storedScale: string | undefined;
const save = jest.fn((mode: string) => {
  stored = mode;
});
const savePalette = jest.fn((palette: string) => {
  storedPalette = palette;
});

describe('ThemeScreen', () => {
  let setThemeSpy: jest.SpyInstance;
  let setAdaptiveSpy: jest.SpyInstance;

  beforeEach(() => {
    stored = undefined;
    storedPalette = undefined;
    jest.clearAllMocks();
    setThemeSpy = jest.spyOn(UnistylesRuntime, 'setTheme');
    setAdaptiveSpy = jest.spyOn(UnistylesRuntime, 'setAdaptiveThemes');
    configureThemePersistence({
      loadMode: () => stored,
      loadPalette: () => storedPalette,
      saveMode: save,
      savePalette,
      loadFontScale: () => storedScale,
      saveFontScale: jest.fn(),
    });
    // Back to the default (system) preference so each test starts from the same state.
    initTheme();
  });

  afterEach(() => {
    setThemeSpy.mockRestore();
    setAdaptiveSpy.mockRestore();
  });

  test('AC-3: picking Dark applies and persists the dark preference immediately', async () => {
    const { user } = await renderTheme();

    await user.press(screen.getByRole('radio', { name: 'Dark' }));

    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(await currentMode()).toBe('dark');
    expect(save).toHaveBeenLastCalledWith('dark');
    expect(setThemeSpy).toHaveBeenLastCalledWith('dark');
  });

  test('AC-3: picking Light applies and persists the light preference immediately', async () => {
    const { user } = await renderTheme();

    await user.press(screen.getByRole('radio', { name: 'Light' }));

    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(await currentMode()).toBe('light');
    expect(save).toHaveBeenLastCalledWith('light');
  });

  test('AC-3: picking System follows the device theme and persists it', async () => {
    const { user } = await renderTheme();
    await user.press(screen.getByRole('radio', { name: 'Dark' }));

    await user.press(screen.getByRole('radio', { name: 'System' }));

    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked();
    expect(await currentMode()).toBe('system');
    expect(save).toHaveBeenLastCalledWith('system');
    expect(setAdaptiveSpy).toHaveBeenLastCalledWith(true);
  });

  test('the current preference is the one selected when the screen opens', async () => {
    stored = 'light';
    initTheme();

    await renderTheme();

    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'System' })).not.toBeChecked();
  });

  test('AC-T-1: the palette picker lists every palette and marks the current one', async () => {
    await renderTheme();

    for (const name of ['Default', 'Sapphire', 'Amber', 'Orchid']) {
      expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
    }
    expect(screen.getByRole('radio', { name: 'Default' })).toBeChecked();
  });

  test('AC-T-1: picking a palette applies and persists it without changing the mode', async () => {
    const { user } = await renderTheme();
    await user.press(screen.getByRole('radio', { name: 'Dark' }));

    await user.press(screen.getByRole('radio', { name: 'Sapphire' }));

    expect(screen.getByRole('radio', { name: 'Sapphire' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(savePalette).toHaveBeenLastCalledWith('sapphire');
    expect(setThemeSpy).toHaveBeenLastCalledWith('sapphireDark');
  });

  test('the stored palette is the one selected when the screen opens', async () => {
    storedPalette = 'orchid';
    initTheme();

    await renderTheme();

    expect(screen.getByRole('radio', { name: 'Orchid' })).toBeChecked();
  });
});
// @tempo-feature:remote-themes:start

test('AC-13: shows the themes of the server with the others, and chooses one', async () => {
  showRemoteThemes([
    { id: 'rose', name: { en: 'Rose' }, ...palette.brands.orchid },
    { id: 'amber', name: { en: 'Honey' }, ...palette.brands.amber },
  ]);
  await renderTheme();

  for (const name of ['Default', 'Sapphire', 'Honey', 'Orchid', 'Rose']) {
    expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
  }
  expect(screen.queryByRole('radio', { name: 'Amber' })).toBeNull();

  await userEvent.press(screen.getByRole('radio', { name: 'Rose' }));
  expect(screen.getByRole('radio', { name: 'Rose', checked: true })).toBeOnTheScreen();
});
// @tempo-feature:remote-themes:end
