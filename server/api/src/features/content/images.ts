import type { Field } from '../../contract/admin/content-types.ts';
import { LOCALES, type Locale } from '../../contract/content.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem, type FieldError } from '../../shared/problem.ts';
import { imageValue, own, type Values } from './fields.ts';

/**
 * Checks that each image was uploaded, and adds its size. The app then keeps the space free while the
 * picture loads.
 */
export async function addImageSizes(
  tables: Tables,
  fields: readonly Field[],
  values: Values,
): Promise<Values> {
  const names = fields.filter(({ kind }) => kind === 'image').map(({ name }) => name);
  const errors: FieldError[] = [];
  const result: Partial<Record<Locale, NonNullable<Values[Locale]>>> = { ...values };
  for (const locale of LOCALES) {
    for (const name of names) {
      const value = own(values[locale], name);
      if (value !== null) {
        const { media, alt } = imageValue.parse(value);
        const image = await tables.Media.where({ name: media }).first();
        if (image) {
          const { width, height } = image;
          result[locale] = { ...result[locale], [name]: { media, alt, width, height } };
        } else {
          errors.push({ path: `values.${locale}.${name}`, message: 'Upload the picture first' });
        }
      }
    }
  }
  if (errors.length > 0) {
    throw new Problem(400, 'The request is not valid', { errors });
  }
  return result;
}
