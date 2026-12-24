import { afterAll, beforeAll, expect, it } from 'vitest';

import type { TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';

type Fields = { name: string; kind: string; label: string }[];

let api: TestApi;
let cookie: string;

beforeAll(async () => {
  api = await startPortal();
  cookie = (await enter(api, 'admin')).cookie;
});
afterAll(() => api.stop());

const send = (method: 'post' | 'put' | 'delete', path: string, body: object = {}) =>
  call(api, method, path, cookie).send(body);
const title = { name: 'title', kind: 'text', label: 'Title' };
const typeOf = async (name: string) => {
  const reply = await call(api, 'get', '/content-types', cookie);
  return (reply.body as { items: { name: string; fields: Fields }[] }).items.find(
    (type) => type.name === name,
  );
};

it('starts with the types of the template', async () => {
  expect((await typeOf('announcement'))?.fields.map(({ name }) => name)).toEqual([
    'title',
    'body',
    'image',
    'ctaLabel',
    'ctaUrl',
  ]);
  expect(await typeOf('help-article')).toBeDefined();
});

it('serves the entries of a type that an admin made, with every kind of field', async () => {
  const fields = [
    title,
    { name: 'text', kind: 'markdown', label: 'Text' },
    { name: 'day', kind: 'date', label: 'Day' },
    { name: 'open', kind: 'boolean', label: 'Open' },
    { name: 'city', kind: 'select', label: 'City', options: ['Cairo', 'Berlin'] },
    { name: 'constructor', kind: 'link', label: 'Link' },
  ];
  expect((await send('post', '/content-types', { name: 'event', fields })).status).toBe(201);
  const values = {
    en: { title: 'Fair', text: '**Big**', day: '2027-01-31', open: false, city: 'Cairo' },
  };
  const added = await send('post', '/content', { type: 'event', slug: 'fair', values });
  const { id } = added.body as { id: number };
  await send('post', `/content/${id}/publish`, { version: 1 });
  const shown = await api.request.get('/api/v1/content/event/fair');
  expect(shown.body).toMatchObject({ fields: { ...values.en, constructor: null } });
});

it.each([
  ['a day that does not exist', { day: '2027-02-31' }],
  ['a city that is not an option', { city: 'Rome' }],
  ['a text instead of yes or no', { open: 'yes' }],
])('refuses %s', async (_name, value) => {
  const reply = await send('post', '/content', {
    type: 'event',
    slug: 'bad',
    values: { en: value },
  });
  expect(reply.body).toMatchObject({
    status: 400,
    errors: [{ path: `values.en.${Object.keys(value)[0] ?? ''}` }],
  });
});

it('protects the fields that the app reads', async () => {
  const fields = (await typeOf('announcement'))?.fields ?? [];
  const without = fields.filter(({ name }) => name !== 'title');
  const put = (next: object) =>
    send('put', '/content-types/announcement', { fields: next, seen: fields });
  expect((await put(without)).status).toBe(400);
  const reply = await put([
    { ...title, label: 'Headline', required: false },
    ...without,
    { name: 'note', kind: 'text', label: 'Note' },
  ]);
  expect(reply.body).toMatchObject({
    fields: [{ name: 'title', label: 'Headline', required: true, locked: true }, ...without, {}],
  });
  expect((await send('delete', '/content-types/announcement')).status).toBe(409);
});

it('keeps the kind of a field, and never serves a value of an old kind', async () => {
  await send('post', '/content-types', { name: 'fact', fields: [title] });
  const added = await send('post', '/content', {
    type: 'fact',
    slug: 'one',
    values: { en: { title: 'Text' } },
  });
  const { id } = added.body as { id: number };
  await send('post', `/content/${id}/publish`, { version: 1 });
  const put = async (fields: object[]) =>
    send('put', '/content-types/fact', { fields, seen: (await typeOf('fact'))?.fields });
  expect((await put([{ ...title, kind: 'boolean' }])).status).toBe(400);
  await put([{ ...title, name: 'other' }]);
  await put([{ ...title, kind: 'boolean' }]);
  const shown = await api.request.get('/api/v1/content/fact/one');
  expect(shown.body).toMatchObject({ fields: { title: null } });
});

it('refuses an edit that started before somebody else changed the type', async () => {
  await send('post', '/content-types', { name: 'shared', fields: [title] });
  const seen = (await typeOf('shared'))?.fields;
  const put = (name: string) =>
    send('put', '/content-types/shared', { seen, fields: [title, { ...title, name }] });
  expect((await put('first')).status).toBe(200);
  expect((await put('second')).status).toBe(409);
  expect((await typeOf('shared'))?.fields.map(({ name }) => name)).toEqual(['title', 'first']);
});

it('removes only a type without entries', async () => {
  expect((await send('delete', '/content-types/fact')).status).toBe(409);
  await send('post', '/content-types', { name: 'empty', fields: [title] });
  expect((await send('post', '/content-types', { name: 'empty', fields: [title] })).status).toBe(
    409,
  );
  expect((await send('delete', '/content-types/empty')).status).toBe(200);
  expect((await api.request.get('/api/v1/content/empty')).status).toBe(404);
});

it.each([
  ['no fields', []],
  ['two fields with one name', [title, title]],
  ['a select without options', [{ ...title, kind: 'select' }]],
  ['a name that is no name in code', [{ ...title, name: '__proto__' }]],
])('refuses a type with %s', async (_name, fields) => {
  expect((await send('post', '/content-types', { name: 'bad', fields })).status).toBe(400);
});
