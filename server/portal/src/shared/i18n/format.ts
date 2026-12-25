import type { Locale } from 'api/contract/content.ts';
import { useTranslation } from 'react-i18next';

/** Which way a text in this language of the app runs. */
export const directionOf = (locale: Locale) => (locale === 'ar' ? 'rtl' : 'ltr');

/** Dates and numbers the way the chosen language writes them. */
export function useFormat() {
  const { i18n } = useTranslation();
  const { language } = i18n;
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const moment = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const names = new Intl.DisplayNames(language, { type: 'language' });
  const number = new Intl.NumberFormat(language);
  return {
    day: (iso: string) => day.format(new Date(iso)),
    moment: (iso: string) => moment.format(new Date(iso)),
    languageName: (code: string) => names.of(code) ?? code,
    number: (value: number) => number.format(value),
  };
}
