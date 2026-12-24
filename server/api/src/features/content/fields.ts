import { z } from 'zod';

import type { Field, FieldKind } from '../../contract/admin/content-types.ts';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '../../contract/content.ts';
import { Problem, type FieldError } from '../../shared/problem.ts';

type Json = z.infer<ReturnType<typeof z.json>>;
type Fields = Readonly<Record<string, Json>>;
export type Values = Readonly<Partial<Record<Locale, Fields>>>;

export const valuesSchema = z.partialRecord(z.enum(LOCALES), z.record(z.string(), z.json()));

/** `text[name]` would also find what every object has: a field may be called `constructor`. */
export const own = (fields: Fields | undefined, name: string): Json =>
  fields && Object.hasOwn(fields, name) ? (fields[name] ?? null) : null;

/** The app opens only these, and hides a button with any other address. See its `isSafeUrl`. */
// eslint-disable-next-line no-control-regex -- control characters are what this refuses
const LINK = /^(?:https?|mailto):[^\s\u0000-\u001f\u007f]+$/i;

/** An image as it is stored. The address is made when somebody asks, see `media.ts`. */
export const imageValue = z.object({
  media: z.string().max(1000),
  alt: z.string().trim().max(300).default(''),
  width: z.int().positive().optional(),
  height: z.int().positive().optional(),
});

const line = z.string().trim().max(500);
const KINDS = {
  text: line.regex(/^[^\n\r]*$/, 'Only one line'),
  markdown: z.string().trim().max(50_000),
  image: imageValue,
  link: line.regex(LINK, 'Start with https:// or mailto:'),
  date: z.iso.date(),
  boolean: z.boolean(),
  select: line,
} satisfies Record<FieldKind, z.ZodType>;

/** What it takes to read a value. The rest of a field is for the editor. */
export type ReadField = Pick<Field, 'name' | 'kind' | 'options'>;

function schemaOf({ kind, options = [] }: ReadField): z.ZodType<Json> {
  return kind === 'select' ? z.enum(options) : (KINDS[kind] as z.ZodType<Json>);
}

export const isEmpty = (value: Json) =>
  value === null || (typeof value === 'string' && value.trim() === '');

/**
 * Checks what an editor saves. Empty fields and languages are dropped: "empty" means "not translated",
 * and the app then shows the English text.
 */
export function checkValues(fields: readonly Field[], values: Values): Values {
  const errors: FieldError[] = [];
  const known = new Map(fields.map((field) => [field.name, field]));
  const result: Partial<Record<Locale, Fields>> = {};
  for (const locale of LOCALES) {
    const checked: [string, Json][] = [];
    for (const [name, value] of Object.entries(values[locale] ?? {})) {
      const field = known.get(name);
      const path = `values.${locale}.${name}`;
      if (!field) {
        errors.push({ path, message: 'The type has no such field' });
      } else if (!isEmpty(value)) {
        const { success, data, error } = schemaOf(field).safeParse(value);
        if (success) {
          checked.push([name, data]);
        } else {
          errors.push({ path, message: error.issues[0]?.message ?? 'Not valid' });
        }
      }
    }
    if (checked.length > 0) {
      result[locale] = Object.fromEntries(checked);
    }
  }
  if (errors.length > 0) {
    throw new Problem(400, 'The request is not valid', { errors });
  }
  return result;
}

/** The value of a field, or `null` when it no longer fits what an admin made of the field. */
export function readValue(field: ReadField, fields: Fields | undefined): Json {
  const value = own(fields, field.name);
  if (value === null) {
    return null;
  }
  const { success, data } = schemaOf(field).safeParse(value);
  return success ? data : null;
}

/** What is left of old values, after the type has changed. */
export function keepFitting(fields: readonly Field[], values: Values): Values {
  const entries = LOCALES.map((locale) => {
    const left = fields
      .map((field) => [field.name, readValue(field, values[locale])] as const)
      .filter(([, value]) => value !== null);
    return [locale, Object.fromEntries(left)] as const;
  });
  return Object.fromEntries(entries.filter(([, left]) => Object.keys(left).length > 0));
}

/** The other languages fall back to English, so only English has to be complete. */
export function checkRequired(fields: readonly Field[], values: Values): void {
  const errors = fields
    .filter((field) => field.required && readValue(field, values[DEFAULT_LOCALE]) === null)
    .map(({ name }) => ({ path: `values.${DEFAULT_LOCALE}.${name}`, message: 'Is required' }));
  if (errors.length > 0) {
    throw new Problem(400, 'The entry is not complete', { errors });
  }
}

/** What to call an entry in a list: its first text, in English if there is one. */
export function titleOf(fields: readonly Field[], values: Values, slug: string): string {
  const names = fields.filter(({ kind }) => kind === 'text').map(({ name }) => name);
  for (const locale of LOCALES) {
    for (const name of names) {
      const text = own(values[locale], name);
      if (typeof text === 'string' && text !== '') {
        return text;
      }
    }
  }
  return slug;
}
