import { sheetInset, sheetPadding } from './sheetSpace';

describe('where a sheet ends', () => {
  it('lies in the corner of an iPhone, with its content above the line at the bottom', () => {
    expect(sheetInset(34, 'ios')).toBe(8);
    expect(sheetPadding(34, 'ios')).toBe(26);
  });

  it('stays above the buttons of Android', () => {
    expect(sheetInset(48, 'android')).toBe(48);
    expect(sheetPadding(48, 'android')).toBe(0);
  });

  it('keeps its distance from the edge on a phone without either', () => {
    expect([sheetInset(0, 'ios'), sheetInset(0, 'android')]).toEqual([8, 8]);
    expect([sheetPadding(0, 'ios'), sheetPadding(0, 'android')]).toEqual([0, 0]);
  });
});
