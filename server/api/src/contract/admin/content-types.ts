import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';

export const FIELD_KINDS = [
  'text',
  'markdown',
  'image',
  'link',
  'date',
  'boolean',
  'select',
] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const typeNameInput = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,49}$/, 'Small letters, numbers and dashes, such as help-article');
export const fieldNameInput = z
  .string()
  .regex(/^[a-z][A-Za-z0-9]{0,39}$/, 'Letters and numbers, such as buttonText');
const label = z.string().trim().min(1).max(60);

const FieldInputSchema = z
  .object({
    /** The name in the app's code. */
    name: fieldNameInput,
    kind: z.enum(FIELD_KINDS),
    label: label.meta({ description: 'What the editor reads next to the field' }),
    required: z
      .boolean()
      .default(false)
      .meta({ description: 'An entry without it, in English, cannot be published' }),
    options: z.array(label).max(50).optional().meta({ description: 'Only for `select`' }),
  })
  .refine(({ kind, options }) => (kind === 'select') === (options !== undefined), {
    path: ['options'],
    message: 'A field of the kind `select` needs options, and no other field has them',
  });

const fieldsInput = z
  .array(FieldInputSchema)
  .min(1)
  .max(30)
  .refine((fields) => new Set(fields.map(({ name }) => name)).size === fields.length, {
    message: 'Two fields have the same name',
  });

export const FieldSchema = z
  .object({
    name: z.string(),
    kind: z.enum(FIELD_KINDS),
    label: z.string(),
    required: z.boolean().default(false),
    options: z.array(z.string()).optional(),
    locked: z
      .boolean()
      .default(false)
      .meta({ description: 'The app reads this field, so nobody can remove it' }),
  })
  .meta({ id: 'ContentField' });
export type Field = z.infer<typeof FieldSchema>;

const ContentTypeSchema = z
  .object({ name: z.string(), fields: z.array(FieldSchema), entries: z.int() })
  .meta({ id: 'ContentType' });

const params = z.object({ name: z.string().max(50) });

export const listContentTypes = defineEndpoint({
  id: 'contentTypes.list',
  method: 'get',
  path: '/admin/content-types',
  summary: 'The content types, their fields and how many entries they have',
  tag: 'portal content',
  access: { permission: 'content:read' },
  status: 200,
  response: z.object({ items: z.array(ContentTypeSchema) }),
});

export const addContentType = defineEndpoint({
  id: 'contentTypes.add',
  method: 'post',
  path: '/admin/content-types',
  summary: 'Add a content type',
  tag: 'portal content',
  access: { permission: 'content-types:write' },
  body: z.object({ name: typeNameInput, fields: fieldsInput }),
  status: 201,
  response: ContentTypeSchema,
  problems: { 409: 'There is a type with this name' },
});

export const updateContentType = defineEndpoint({
  id: 'contentTypes.update',
  method: 'put',
  path: '/admin/content-types/:name',
  summary: 'Replace the fields of a type. A field keeps its kind',
  tag: 'portal content',
  access: { permission: 'content-types:write' },
  params,
  body: z.object({
    fields: fieldsInput,
    seen: z.array(FieldSchema).meta({ description: 'The fields that you started from' }),
  }),
  status: 200,
  response: ContentTypeSchema,
  problems: { 404: 'There is no such type', 409: 'Somebody else changed the type' },
});

export const removeContentType = defineEndpoint({
  id: 'contentTypes.remove',
  method: 'delete',
  path: '/admin/content-types/:name',
  summary: 'Remove a type that has no entries',
  tag: 'portal content',
  access: { permission: 'content-types:write' },
  params,
  status: 200,
  response: z.object({ name: z.string() }),
  problems: { 404: 'There is no such type', 409: 'It has entries, or the app reads it' },
});
