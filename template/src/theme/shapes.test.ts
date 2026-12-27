import { shapesFor, type ShapeRole } from './shapes';
import { appThemes } from './themes';

const ROLES: ShapeRole[] = [
  'control',
  'field',
  'chip',
  'check',
  'group',
  'row',
  'card',
  'media',
  'tile',
  'sheet',
  'dialog',
];

describe('shapes', () => {
  test('AC-1: the iPhone has the corners of iOS 26', () => {
    expect(shapesFor('ios')).toEqual({
      control: 9999,
      field: 14,
      chip: 9999,
      check: 6,
      group: 26,
      row: 0,
      card: 26,
      media: 12,
      tile: 8,
      sheet: 34,
      dialog: 34,
    });
  });

  test('AC-1: Android has the corners of Material 3', () => {
    expect(shapesFor('android')).toEqual({
      control: 9999,
      field: 12,
      chip: 8,
      check: 4,
      group: 16,
      row: 4,
      card: 16,
      media: 12,
      tile: 9999,
      sheet: 28,
      dialog: 28,
    });
  });

  test.each(Object.entries(appThemes))('AC-1: the %s theme has every role', (_name, theme) => {
    expect(Object.keys(theme.shapes)).toEqual(ROLES);
  });
});
