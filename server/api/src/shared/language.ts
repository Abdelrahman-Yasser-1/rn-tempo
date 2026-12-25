import type { Request } from 'express';

import { DEFAULT_LOCALE, LOCALES, type Locale } from '../contract/content.ts';

/** The first of the app's languages that the request accepts (`Accept-Language`), or English. */
export function requestLanguage(request: Request): Locale {
  const accepted = request.acceptsLanguages([...LOCALES]);
  return LOCALES.find((locale) => locale === accepted) ?? DEFAULT_LOCALE;
}
