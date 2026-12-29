import { logger } from '@services/logger/logger';
import { STORAGE_KEYS } from '@services/storage/keys';
import { initStorage, storage } from '@services/storage/storage';

import { keepRemoteThemes, readRemoteThemes } from './remoteThemes';

const half = { accent: '#8a3fb0', container: '#f3e6fa', heroFrom: '#4a2060', heroTo: '#241030' };
const rose = {
  id: 'rose',
  name: { en: 'Rose' },
  ink: '#201026',
  spark: '#d79af0',
  light: { ...half, link: '#7a35a0' },
  dark: { ...half, hero: '#2c1838' },
};

let warn: jest.SpyInstance;
beforeAll(initStorage);
beforeEach(() => {
  storage.clearAll();
  warn = jest.spyOn(logger, 'warn').mockImplementation();
});
afterEach(() => {
  warn.mockRestore();
});

test('AC-15: keeps the themes for the next start, and forgets them when the server sends none', () => {
  keepRemoteThemes([rose]);
  expect(readRemoteThemes()).toEqual([rose]);

  keepRemoteThemes(undefined);
  expect(readRemoteThemes()).toEqual([]);
  expect(storage.getString(STORAGE_KEYS.themes)).toBeUndefined();
});

test('AC-14: reads what is left when the kept themes are damaged', () => {
  storage.setString(STORAGE_KEYS.themes, 'not json');
  expect(readRemoteThemes()).toEqual([]);

  storage.setJSON(STORAGE_KEYS.themes, [{ id: 'old' }, rose]);
  expect(readRemoteThemes()).toEqual([rose]);
});

test('AC-14: never throws when the themes cannot be kept', () => {
  const save = jest.spyOn(storage, 'setJSON').mockImplementation(() => {
    throw new Error('full');
  });

  expect(() => {
    keepRemoteThemes([rose]);
  }).not.toThrow();
  expect(warn).toHaveBeenCalledTimes(1);
  save.mockRestore();
});
