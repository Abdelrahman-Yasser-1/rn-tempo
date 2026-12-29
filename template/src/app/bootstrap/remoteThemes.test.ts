import { renderHook } from '@testing-library/react-native';
import { UnistylesRuntime } from 'react-native-unistyles';

import { logger } from '@services/logger/logger';
import { keepRemoteThemes } from '@services/remote-themes';
import { STORAGE_KEYS } from '@services/storage/keys';
import { initStorage, storage } from '@services/storage/storage';
import { palette, useAppTheme } from '@theme/index';

import { initTheme } from './initTheme';

const rose = { id: 'rose', name: { en: 'Rose' }, ...palette.brands.orchid };
const chosen = async () => (await renderHook(() => useAppTheme())).result.current.palette;

beforeAll(initStorage);
beforeEach(() => {
  storage.clearAll();
  initTheme();
});

test('AC-15: a chosen theme of the server is there at the next start', async () => {
  keepRemoteThemes([rose]);
  storage.setString(STORAGE_KEYS.palette, 'rose');

  initTheme();

  expect(await chosen()).toBe('extra1');
});

test('AC-15: the default takes over when the server took the chosen theme away', async () => {
  storage.setString(STORAGE_KEYS.palette, 'rose');

  initTheme();

  expect(await chosen()).toBe('default');
});

test('AC-14: says which theme it left out', () => {
  const warn = jest.spyOn(logger, 'warn').mockImplementation();
  keepRemoteThemes([{ ...rose, light: { ...rose.light, link: '#f0e0f0' } }]);

  initTheme();

  expect(warn).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/^rose: /));
  warn.mockRestore();
});

test.each(['light', 'dark'])(
  'AC-15: %s applies the saved id synchronously and defers later answers',
  async (mode) => {
    const set = jest.spyOn(UnistylesRuntime, 'setTheme');
    const paint = jest.spyOn(UnistylesRuntime, 'updateTheme');
    storage.setString(STORAGE_KEYS.theme, mode);
    storage.setString(STORAGE_KEYS.palette, 'amber');
    initTheme();
    expect(await chosen()).toBe('amber');
    storage.setString(STORAGE_KEYS.palette, 'rose');
    keepRemoteThemes([rose]);
    initTheme();
    const suffix = mode === 'dark' ? 'Dark' : 'Light';
    expect(set).toHaveBeenLastCalledWith('extra1' + suffix);
    expect(paint.mock.invocationCallOrder[0]).toBeLessThan(
      set.mock.invocationCallOrder.at(-1) ?? 0,
    );
    paint.mockClear();
    set.mockClear();
    keepRemoteThemes([
      { ...rose, id: 'blue' },
      { ...rose, ...palette.brands.sapphire },
    ]);
    expect(paint).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(await chosen()).toBe('extra1');
    initTheme();
    expect(set).toHaveBeenLastCalledWith('extra2' + suffix);
    set.mockRestore();
    paint.mockRestore();
    expect(await chosen()).toBe('extra2');
    keepRemoteThemes([]);
    initTheme();
    expect(await chosen()).toBe('default');
    keepRemoteThemes([rose]);
    initTheme();
    expect(await chosen()).toBe('extra1');
  },
);
