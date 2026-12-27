import { I18nManager } from 'react-native';
import { findBestLanguageTag } from 'react-native-localize';
import RNRestart from 'react-native-restart';

import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';

import { i18n } from './i18n';
import {
  isRtlLanguage,
  isSupportedLanguage,
  languageFromTag,
  SUPPORTED_LANGUAGES,
  type Language,
} from './languages';

export {
  FALLBACK_LANGUAGE,
  isRtlLanguage,
  isSupportedLanguage,
  SUPPORTED_LANGUAGES,
  type Language,
} from './languages';

/** Resolution order: persisted choice, then the device locale if supported, then `en`. */
export function getInitialLanguage(): Language {
  const stored = storage.getString(STORAGE_KEYS.language);
  return isSupportedLanguage(stored)
    ? stored
    : languageFromTag(findBestLanguageTag([...SUPPORTED_LANGUAGES])?.languageTag);
}

/** Aligns the native layout direction with the language; takes effect on the next launch. */
export function applyLayoutDirection(language: Language): void {
  const isRtl = isRtlLanguage(language);
  // Not `allowRTL(true)`: on a phone set to an RTL language that alone mirrors the app in English too.
  I18nManager.allowRTL(isRtl);
  I18nManager.forceRTL(isRtl);
}

/**
 * For the start of the app: restarts it when the screen is not mirrored for the language, as on the
 * first start of a phone in Arabic. Once for a language, so a phone that keeps its direction still
 * opens the app.
 */
export function alignLayoutDirection(language: Language): void {
  const isAligned = I18nManager.isRTL === isRtlLanguage(language);
  applyLayoutDirection(language);
  if (isAligned) {
    storage.remove(STORAGE_KEYS.directionRestart);
  } else if (storage.getString(STORAGE_KEYS.directionRestart) !== language) {
    storage.setString(STORAGE_KEYS.directionRestart, language);
    RNRestart.restart();
  }
}

/**
 * Persists and applies a language. Only a switch between LTR and RTL needs a native restart
 * (contract C11), so callers confirm with the user first in that case; two LTR languages apply live.
 * Resolves `true` when a restart was triggered.
 */
export async function changeLanguage(language: Language): Promise<boolean> {
  storage.setString(STORAGE_KEYS.language, language);
  await i18n.changeLanguage(language);

  const isDirectionChange = I18nManager.isRTL !== isRtlLanguage(language);
  applyLayoutDirection(language);
  if (isDirectionChange) {
    RNRestart.restart();
  }
  return isDirectionChange;
}
