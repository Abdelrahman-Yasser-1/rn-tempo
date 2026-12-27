/* eslint-disable @typescript-eslint/unbound-method -- asserting on jest mock functions of the restart module */
import { I18nManager } from 'react-native';
import { findBestLanguageTag } from 'react-native-localize';
import RNRestart from 'react-native-restart';

import { i18n } from '@services/i18n/i18n';
import { initStorage, storage } from '@services/storage/storage';

import { initI18n } from './initI18n';

const phone = (languageTag: string, isMirrored: boolean) => {
  jest.mocked(findBestLanguageTag).mockReturnValue({ languageTag, isRTL: languageTag === 'ar' });
  jest.replaceProperty(I18nManager, 'isRTL', isMirrored);
};

beforeAll(async () => {
  await initStorage();
});

beforeEach(() => {
  storage.clearAll();
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('initI18n', () => {
  it('AC-14: restarts once when the first start is Arabic and not mirrored yet', async () => {
    const forceRTL = jest.spyOn(I18nManager, 'forceRTL');
    phone('ar', false);
    await initI18n();
    expect(i18n.language).toBe('ar');
    expect(forceRTL).toHaveBeenCalledWith(true);
    expect(RNRestart.restart).toHaveBeenCalledTimes(1);
  });

  it('AC-14: restarts once when the phone went back to a language from left to right', async () => {
    phone('en', true);
    await initI18n();
    expect(RNRestart.restart).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ar', true],
    ['en', false],
  ])('does not restart when %s has its direction already', async (language, isMirrored) => {
    phone(language, isMirrored);
    await initI18n();
    expect(RNRestart.restart).not.toHaveBeenCalled();
  });

  it('AC-14: never restarts twice in a row when the direction does not change', async () => {
    phone('ar', false);
    await initI18n();
    await initI18n();
    expect(RNRestart.restart).toHaveBeenCalledTimes(1);
  });

  it('AC-14: may restart again after a start with the right direction', async () => {
    phone('ar', false);
    await initI18n();
    phone('ar', true);
    await initI18n();
    phone('en', true);
    await initI18n();
    expect(RNRestart.restart).toHaveBeenCalledTimes(2);
  });
});
