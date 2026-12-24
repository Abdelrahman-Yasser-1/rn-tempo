import type { Field } from 'api/contract/admin/content-types.ts';
import { LOCALES, type Locale } from 'api/contract/content.ts';

import type { Entry } from './content.ts';

export type Values = Entry['values'];
export type Value = NonNullable<Values[Locale]>[string];
export type Picture = { media: string; alt: string; width?: number; height?: number };

/** The language that fills what the others leave empty. */
export const BASE: Locale = 'en';
export const directionOf = (locale: Locale) => (locale === 'ar' ? 'rtl' : 'ltr');

/** `null` is "not filled in". A field may have a name that every object knows, such as `constructor`. */
export function valueOf(values: Values, locale: Locale, name: string): Value {
  const fields = values[locale];
  return fields && Object.hasOwn(fields, name) ? (fields[name] ?? null) : null;
}

export const textOfValue = (value: Value): string => (typeof value === 'string' ? value : '');

export function pictureOf(value: Value): Picture | null {
  const isPicture = typeof value === 'object' && value !== null && 'media' in value;
  return isPicture ? (value as Picture) : null;
}

/** An empty field is left out, the way the API saves it. */
export function withValue(values: Values, locale: Locale, name: string, value: Value): Values {
  const rest = Object.entries(values[locale] ?? {}).filter(([other]) => other !== name);
  const isEmpty = value === null || value === '';
  return { ...values, [locale]: Object.fromEntries(isEmpty ? rest : [...rest, [name, value]]) };
}

export const isSame = (fields: readonly Field[], one: Values, other: Values): boolean =>
  LOCALES.every((locale) =>
    fields.every(
      ({ name }) =>
        JSON.stringify(valueOf(one, locale, name)) === JSON.stringify(valueOf(other, locale, name)),
    ),
  );

export const isTranslated = (values: Values, locale: Locale): boolean =>
  Object.keys(values[locale] ?? {}).length > 0;

/** What still stops the entry from being published. */
export const missingFields = (fields: readonly Field[], values: Values): Field[] =>
  fields.filter(({ name, required }) => required && valueOf(values, BASE, name) === null);

/** `help-article` for people: "Help article". */
export const typeLabel = (name: string): string =>
  (name.charAt(0).toUpperCase() + name.slice(1)).replaceAll('-', ' ');
