import { shapes } from './shapes';
import { appThemes } from './themes';

describe('shapes', () => {
  test('AC-4: both platforms have the same soft corners', () => {
    expect(shapes).toEqual({
      control: 9999,
      field: 20,
      chip: 9999,
      check: 8,
      group: 28,
      row: 0,
      card: 28,
      media: 20,
      tile: 24,
      hero: 32,
      sheet: 38,
      dialog: 32,
    });
  });

  test.each(Object.entries(appThemes))('AC-4: the %s theme has every role', (_name, theme) => {
    expect(theme.shapes).toEqual(shapes);
  });
});
