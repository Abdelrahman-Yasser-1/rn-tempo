import { logger } from '@services/logger/logger';

import { parseThemes } from './parseThemes';

const rose = {
  id: 'rose',
  name: { en: 'Rose', ar: 'وردي' },
  ink: '#201026',
  spark: '#d79af0',
  light: {
    accent: '#8a3fb0',
    link: '#7a35a0',
    container: '#f3e6fa',
    heroFrom: '#4a2060',
    heroTo: '#241030',
  },
  dark: {
    accent: '#c07be0',
    container: '#3a2348',
    hero: '#2c1838',
    heroFrom: '#4a2a5e',
    heroTo: '#221030',
  },
};

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation();
});
afterEach(() => {
  warn.mockRestore();
});

test('AC-13: reads a theme with its colours and names', () => {
  expect(parseThemes([rose])).toEqual([rose]);
  expect(warn).not.toHaveBeenCalled();
});

test('AC-16: no themes are no problem', () => {
  expect(parseThemes(undefined)).toEqual([]);
  expect(parseThemes(null)).toEqual([]);
  expect(parseThemes([])).toEqual([]);
  expect(warn).not.toHaveBeenCalled();
});

test.each([
  ['no list', { rose }],
  ['a text', 'rose'],
])('AC-14: %s gives no themes, with a warning', (_name, value) => {
  expect(parseThemes(value)).toEqual([]);
  expect(warn).toHaveBeenCalledTimes(1);
});

test.each([
  ['a colour that is none', { ...rose, id: 'bad', ink: 'red' }],
  ['a colour that is missing', { ...rose, id: 'bad', light: { ...rose.light, accent: undefined } }],
  ['no English name', { ...rose, id: 'bad', name: { ar: 'وردي' } }],
  ['an empty name', { ...rose, id: 'bad', name: { en: ' ' } }],
  ['no id', { ...rose, id: undefined }],
  ['nothing', null],
])('AC-14: leaves out a theme with %s, and only that one', (_name, wrong) => {
  expect(parseThemes([wrong, rose])).toEqual([rose]);
  expect(warn).toHaveBeenCalledTimes(1);
});

test('the last of two themes with one id counts', () => {
  const later = { ...rose, name: { en: 'Later' } };

  expect(parseThemes([rose, later])).toEqual([later]);
});

test('AC-14: rejects malformed fields without hiding a valid constructor id', () => {
  const valid = { ...rose, id: 'constructor' };
  const wrong = [
    { id: '__proto__' },
    { id: 2 },
    { name: [] },
    { name: { en: false } },
    { dark: null },
    { light: 42 },
    { spark: {} },
    ...['#fff', '#FFFFFFFF', 'rgb()', '#１２３４５６', 'x'.repeat(10000)].map((ink) => ({ ink })),
    ...['\u200f', '\u202eRose', 'x'.repeat(10000)].map((en) => ({ name: { en } })),
  ];
  for (const fields of wrong) {
    expect(parseThemes([{ ...rose, ...fields }, valid])).toEqual([valid]);
  }
  expect(warn).toHaveBeenCalledTimes(wrong.length);
});

test('AC-14: bounds work and warnings to the eight server entries and one overflow warning', () => {
  expect(parseThemes([rose, ...Array.from({ length: 10000 }, () => null)])).toEqual([rose]);
  expect(warn).toHaveBeenCalledTimes(8);
});
