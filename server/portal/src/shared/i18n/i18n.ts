import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { ar } from './ar.ts';
import { en } from './en.ts';

export const LANGUAGES = { en: 'English', ar: 'العربية' } as const;
export type Language = keyof typeof LANGUAGES;

const STORAGE_KEY = 'portal.language';
const isLanguage = (value: string | null): value is Language => value === 'en' || value === 'ar';

function firstLanguage(): Language {
  const saved = localStorage.getItem(STORAGE_KEY);
  const known = [saved, ...navigator.languages.map((tag) => tag.slice(0, 2))].find(isLanguage);
  return known ?? 'en';
}

/** Also turns the whole page around for Arabic. */
function applyToPage(language: string): void {
  document.documentElement.lang = language;
  document.documentElement.dir = i18n.dir(language);
}

i18n.on('languageChanged', applyToPage);

void i18n.use(initReactI18next).init({
  lng: firstLanguage(),
  fallbackLng: 'en',
  resources: { en: { translation: en }, ar: { translation: ar } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

export function changeLanguage(language: Language): void {
  localStorage.setItem(STORAGE_KEY, language);
  void i18n.changeLanguage(language);
}

export { i18n };
