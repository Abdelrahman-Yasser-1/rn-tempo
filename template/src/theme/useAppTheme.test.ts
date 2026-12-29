import { act, renderHook } from '@testing-library/react-native';
import { Appearance } from 'react-native';
import { UnistylesRuntime } from 'react-native-unistyles';

import { appThemes, buildTypography } from './themes';
import {
  configureThemePersistence,
  endPreview,
  initTheme,
  previewFontScale,
  previewTheme,
  useAppTheme,
} from './useAppTheme';

let storedMode: string | undefined;
let storedPalette: string | undefined;
let storedScale: string | undefined;
const saveMode = jest.fn((mode: string) => {
  storedMode = mode;
});
const savePalette = jest.fn((palette: string) => {
  storedPalette = palette;
});

const saveFontScale = jest.fn((scale: number) => {
  storedScale = String(scale);
});

const updateTheme = jest.spyOn(UnistylesRuntime, 'updateTheme');
const setAdaptiveThemes = jest.spyOn(UnistylesRuntime, 'setAdaptiveThemes');
const setTheme = jest.spyOn(UnistylesRuntime, 'setTheme');
const getColorScheme = jest.spyOn(Appearance, 'getColorScheme');
const addChangeListener = jest.spyOn(Appearance, 'addChangeListener');

beforeEach(() => {
  storedMode = undefined;
  storedPalette = undefined;
  storedScale = undefined;
  jest.clearAllMocks();
  getColorScheme.mockReturnValue('light');
  configureThemePersistence({
    loadMode: () => storedMode,
    loadPalette: () => storedPalette,
    saveMode,
    savePalette,
    loadFontScale: () => storedScale,
    saveFontScale,
  });
});

describe('useAppTheme', () => {
  test('AC-2: defaults to system mode and the default palette with adaptive themes on', () => {
    initTheme();

    expect(setAdaptiveThemes).toHaveBeenCalledWith(true);
    expect(setTheme).not.toHaveBeenCalled();
  });

  test('AC-2: restores a stored explicit mode at init', () => {
    storedMode = 'dark';

    initTheme();

    expect(setAdaptiveThemes).toHaveBeenCalledWith(false);
    expect(setTheme).toHaveBeenCalledWith('dark');
  });

  test('AC-2: restores a stored palette together with the mode', () => {
    storedMode = 'dark';
    storedPalette = 'amber';

    initTheme();

    expect(setTheme).toHaveBeenLastCalledWith('amberDark');
  });

  test('migration: a value stored by the old preference stays valid as the mode', async () => {
    for (const old of ['light', 'dark', 'system'] as const) {
      storedMode = old;
      storedPalette = undefined;

      initTheme();

      const state = await readState();
      expect(state.mode).toBe(old);
      expect(state.palette).toBe('default');
    }
  });

  test('AC-2: ignores invalid stored values', async () => {
    storedMode = 'sepia';
    storedPalette = 'neon';

    initTheme();

    expect(setAdaptiveThemes).toHaveBeenCalledWith(true);
    expect(await readState()).toMatchObject({ mode: 'system', palette: 'default' });
  });

  test('AC-12: a stored palette of an older version becomes the default', async () => {
    storedPalette = 'ocean';

    initTheme();

    expect(await readState()).toMatchObject({ palette: 'default' });
  });

  test('AC-2: switching mode at runtime updates the hook without remounting and persists', async () => {
    initTheme();
    const { result } = await renderHook(() => useAppTheme());
    expect(result.current.mode).toBe('system');
    expect(result.current.theme.colors.primary).toBeDefined();

    await act(() => {
      result.current.setMode('dark');
    });

    expect(result.current.mode).toBe('dark');
    expect(saveMode).toHaveBeenLastCalledWith('dark');
    expect(setAdaptiveThemes).toHaveBeenLastCalledWith(false);
    expect(setTheme).toHaveBeenLastCalledWith('dark');

    await act(() => {
      result.current.setMode('system');
    });

    expect(result.current.mode).toBe('system');
    expect(setAdaptiveThemes).toHaveBeenLastCalledWith(true);
  });

  test('AC-2: switching palette keeps the mode and persists the palette', async () => {
    storedMode = 'dark';
    initTheme();
    const { result } = await renderHook(() => useAppTheme());

    await act(() => {
      result.current.setPalette('sapphire');
    });

    expect(result.current.palette).toBe('sapphire');
    expect(result.current.mode).toBe('dark');
    expect(savePalette).toHaveBeenLastCalledWith('sapphire');
    expect(saveMode).not.toHaveBeenCalled();
    expect(setTheme).toHaveBeenLastCalledWith('sapphireDark');
  });

  test('a brand palette in system mode follows the device scheme, including later changes', async () => {
    getColorScheme.mockReturnValue('dark');
    const remove = jest.fn();
    let onChange: Parameters<typeof Appearance.addChangeListener>[0] = () => {
      /* replaced when the listener registers */
    };
    addChangeListener.mockImplementation((listener) => {
      onChange = listener;
      return { remove };
    });
    initTheme();
    const { result } = await renderHook(() => useAppTheme());

    await act(() => {
      result.current.setPalette('orchid');
    });

    expect(setAdaptiveThemes).toHaveBeenLastCalledWith(false);
    expect(setTheme).toHaveBeenLastCalledWith('orchidDark');

    onChange({ colorScheme: 'light' });

    expect(setTheme).toHaveBeenLastCalledWith('orchidLight');

    await act(() => {
      result.current.setMode('light');
    });

    expect(remove).toHaveBeenCalledTimes(1);
    expect(setTheme).toHaveBeenLastCalledWith('orchidLight');
  });

  test('going back to the default palette in system mode re-enables adaptive themes', async () => {
    initTheme();
    const { result } = await renderHook(() => useAppTheme());
    await act(() => {
      result.current.setPalette('amber');
    });

    await act(() => {
      result.current.setPalette('default');
    });

    expect(setAdaptiveThemes).toHaveBeenLastCalledWith(true);
  });
});

describe('font scale', () => {
  const THEME_COUNT = Object.keys(appThemes).length;

  test('AC-F-3: a stored scale rebuilds the typography of every theme at init', () => {
    storedScale = '1.3';

    initTheme();

    expect(updateTheme).toHaveBeenCalledTimes(THEME_COUNT);
    const [name, updater] = updateTheme.mock.calls[0] ?? [];
    expect(name).toBeDefined();
    const next = updater?.(appThemes.light);
    expect(next?.typography.body.fontSize).toBe(buildTypography(1.3).body.fontSize);
  });

  test('AC-F-3: a missing or unknown stored scale means 1 and rebuilds nothing', async () => {
    for (const stored of [undefined, '2', 'big', '']) {
      storedScale = stored;

      initTheme();

      expect((await readState()).fontScale).toBe(1);
    }
    expect(updateTheme).not.toHaveBeenCalled();
  });

  test('AC-F-1: setFontScale persists, rebuilds every theme and updates the hook', async () => {
    initTheme();
    const { result } = await renderHook(() => useAppTheme());

    await act(() => {
      result.current.setFontScale(1.15);
    });

    expect(result.current.fontScale).toBeCloseTo(1.15);
    expect(saveFontScale).toHaveBeenCalledTimes(1);
    expect(updateTheme).toHaveBeenCalledTimes(THEME_COUNT);
    expect(new Set(updateTheme.mock.calls.map(([name]) => name))).toEqual(
      new Set(Object.keys(appThemes)),
    );
  });

  test('changing the text size does not touch mode or palette', async () => {
    initTheme();
    const { result } = await renderHook(() => useAppTheme());

    await act(() => {
      result.current.setFontScale(0.9);
    });

    expect(saveMode).not.toHaveBeenCalled();
    expect(savePalette).not.toHaveBeenCalled();
    expect(setTheme).not.toHaveBeenCalled();
  });
});

describe('preview', () => {
  test('AC-4: shows a theme and a text size, saves nothing, and brings the choices back', async () => {
    storedMode = 'dark';
    storedPalette = 'sapphire';
    initTheme();
    jest.clearAllMocks();

    previewTheme('amberLight');
    previewFontScale(1.3);
    expect(setTheme).toHaveBeenLastCalledWith('amberLight');
    expect(updateTheme.mock.lastCall?.[1](appThemes.light).typography.body.fontSize).toBe(
      buildTypography(1.3).body.fontSize,
    );
    expect(await readState()).toMatchObject({ mode: 'dark', palette: 'sapphire', fontScale: 1 });

    endPreview();
    expect(setTheme).toHaveBeenLastCalledWith('sapphireDark');
    expect(updateTheme.mock.lastCall?.[1](appThemes.light).typography.body.fontSize).toBe(
      buildTypography(1).body.fontSize,
    );
    expect(saveMode).not.toHaveBeenCalled();
    expect(savePalette).not.toHaveBeenCalled();
    expect(saveFontScale).not.toHaveBeenCalled();
  });

  test('AC-4: a preview of a theme alone leaves the text size alone', () => {
    initTheme();
    previewTheme('dark');
    endPreview();
    expect(setAdaptiveThemes).toHaveBeenLastCalledWith(true);
    expect(updateTheme).not.toHaveBeenCalled();
  });
});

/** Current choices as the hook would report them, without a render. */
async function readState() {
  const { result } = await renderHook(() => useAppTheme());
  return result.current;
}
