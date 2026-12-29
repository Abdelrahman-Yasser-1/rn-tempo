import { getSelectionColors } from './selectionColors';
import { contrast } from './testContrast';
import { appThemes } from './themes';

describe.each(Object.entries(appThemes))('AC-3: marked text in a field (%s)', (_name, theme) => {
  test('stays readable on Android, which paints the colour as it is', () => {
    const { selectionColor, cursorColor, selectionHandleColor } = getSelectionColors(
      theme,
      'android',
    );
    expect(contrast(theme.colors.textPrimary, selectionColor)).toBeGreaterThanOrEqual(4.5);
    expect([cursorColor, selectionHandleColor]).toEqual([
      theme.colors.primary,
      theme.colors.primary,
    ]);
  });

  test('has one colour on an iPhone, which thins it out by itself', () => {
    expect(getSelectionColors(theme, 'ios')).toEqual({ selectionColor: theme.colors.primary });
  });
});
