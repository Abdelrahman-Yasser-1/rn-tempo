import { z } from 'zod';

import { LOCALES } from '../content.ts';
import { defineEndpoint } from '../endpoint.ts';
import { typeNameInput } from './content-types.ts';
import { idParams, isoDate, pageInput, pageOf } from './shared.ts';

/** `ended`: its time is over. The app shows only `live`. */
export const CONTENT_STATES = ['draft', 'scheduled', 'live', 'ended'] as const;
export type ContentState = (typeof CONTENT_STATES)[number];

export const slugInput = z
  .string()
  .max(100)
  .regex(
    /^(?=.*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Small letters, numbers and dashes, with at least one letter',
  );

const values = z
  .partialRecord(z.enum(LOCALES), z.record(z.string(), z.json()))
  .meta({ description: 'The fields for each language. Leave out what is not translated' });

const summary = {
  id: z.int(),
  type: z.string(),
  slug: z.string(),
  title: z.string().meta({ description: 'The first text of the entry, or its slug' }),
  state: z.enum(CONTENT_STATES),
  hasChanges: z.boolean().meta({ description: 'The newest version is not the one in the app' }),
  version: z.int(),
  savedAt: isoDate,
};

const EntrySummarySchema = z.object(summary).meta({ id: 'PortalEntrySummary' });
const EntrySchema = z
  .object({
    ...summary,
    values,
    publishedVersion: z.int().nullable(),
    publishAt: isoDate.nullable(),
    expireAt: isoDate.nullable(),
  })
  .meta({ id: 'PortalEntry' });

const read = { permission: 'content:read' } as const;
const write = { permission: 'content:write' } as const;
const tag = 'portal content';
/** Texts in five languages. Arabic needs two bytes for each letter. */
const bodyLimit = '2mb';
const version = z.int().min(1).meta({ description: 'The version that you see' });
const problems = { 404: 'Not found', 409: 'Somebody saved a newer version' };

export const listEntries = defineEndpoint({
  id: 'portalContent.list',
  method: 'get',
  path: '/admin/content',
  summary: 'Every entry, also drafts, the last saved first',
  tag,
  access: read,
  query: z.object({ type: typeNameInput.optional(), page: pageInput }),
  status: 200,
  response: pageOf(EntrySummarySchema),
});

export const readEntry = defineEndpoint({
  id: 'portalContent.get',
  method: 'get',
  path: '/admin/content/:id',
  summary: 'One entry with its newest text',
  tag,
  access: read,
  params: idParams,
  status: 200,
  response: EntrySchema,
  problems: { 404: 'Not found' },
});

const saved = {
  number: z.int(),
  savedBy: z.string(),
  savedAt: isoDate,
  published: z.boolean().meta({ description: 'The app shows this one' }),
};

export const listVersions = defineEndpoint({
  id: 'portalContent.versions',
  method: 'get',
  path: '/admin/content/:id/versions',
  summary: 'The saved versions of an entry, the newest first',
  tag,
  access: read,
  params: idParams,
  query: z.object({ page: pageInput }),
  status: 200,
  response: pageOf(z.object({ ...saved, title: z.string() }).meta({ id: 'ContentVersion' })),
  problems: { 404: 'Not found' },
});

export const readVersion = defineEndpoint({
  id: 'portalContent.version',
  method: 'get',
  path: '/admin/content/:id/versions/:number',
  summary: 'The texts of an old version, without what no longer fits the type',
  tag,
  access: read,
  params: idParams.extend({ number: z.coerce.number().int().min(1) }),
  status: 200,
  response: z.object({ ...saved, values }).meta({ id: 'ContentVersionTexts' }),
  problems: { 404: 'Not found' },
});

export const addEntry = defineEndpoint({
  id: 'portalContent.add',
  method: 'post',
  path: '/admin/content',
  summary: 'Start an entry. The app does not show it yet',
  tag,
  access: write,
  body: z.object({ type: typeNameInput, slug: slugInput, values }),
  bodyLimit,
  status: 201,
  response: EntrySchema,
  problems: { 404: 'There is no such type', 409: 'The type has an entry with this slug' },
});

export const saveEntry = defineEndpoint({
  id: 'portalContent.save',
  method: 'put',
  path: '/admin/content/:id',
  summary: 'Save a new version. The app keeps showing the published one',
  tag,
  access: write,
  params: idParams,
  body: z.object({ version, values }),
  bodyLimit,
  status: 200,
  response: EntrySchema,
  problems,
});

export const publishEntry = defineEndpoint({
  id: 'portalContent.publish',
  method: 'post',
  path: '/admin/content/:id/publish',
  summary: 'Show the newest version in the app, now or later',
  tag,
  access: write,
  params: idParams,
  body: z.object({
    version,
    publishAt: isoDate.nullable().default(null).meta({ description: 'Null for now' }),
    expireAt: isoDate.nullable().default(null).meta({ description: 'Null for no end' }),
  }),
  status: 200,
  response: EntrySchema,
  problems,
});

export const unpublishEntry = defineEndpoint({
  id: 'portalContent.unpublish',
  method: 'post',
  path: '/admin/content/:id/unpublish',
  summary: 'Take an entry out of the app',
  tag,
  access: write,
  params: idParams,
  status: 200,
  response: EntrySchema,
  problems: { 404: 'Not found', 409: 'It is not published' },
});

export const restoreEntry = defineEndpoint({
  id: 'portalContent.restore',
  method: 'post',
  path: '/admin/content/:id/restore',
  summary: 'Save an old version as the newest. Publish it to show it in the app',
  tag,
  access: write,
  params: idParams,
  body: z.object({ version, number: z.int().min(1) }),
  status: 200,
  response: EntrySchema,
  problems,
});

export const removeEntry = defineEndpoint({
  id: 'portalContent.remove',
  method: 'delete',
  path: '/admin/content/:id',
  summary: 'Delete an entry that is not published, with all its versions',
  tag,
  access: write,
  params: idParams,
  status: 200,
  response: z.object({ id: z.int() }),
  problems: { 404: 'Not found', 409: 'It is published' },
});
