import { afterAll, beforeAll, expect, it } from 'vitest';

import type { TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';

type Entry = {
  id: number;
  title: string;
  state: string;
  hasChanges: boolean;
  version: number;
  values: Record<string, object>;
};
type Shown = { locale: string; fallbackFields: string[]; fields: object; publishedAt: string };

const DAY = 24 * 3600;
let api: TestApi;
let cookie: string;
let count = 0;

beforeAll(async () => {
  api = await startPortal();
  cookie = (await enter(api, 'editor')).cookie;
});
afterAll(() => api.stop());

const post = (path: string, body: object) => call(api, 'post', path, cookie).send(body);
const read = async (id: number) => (await call(api, 'get', `/content/${id}`, cookie)).body as Entry;
const inDays = (days: number) => new Date(api.now().getTime() + days * DAY * 1000).toISOString();

async function add(values: object = { en: { title: 'Hello' } }) {
  const slug = `entry-${(count += 1)}`;
  const reply = await post('/content', { type: 'announcement', slug, values });
  expect(reply.status).toBe(201);
  const { id } = reply.body as Entry;
  return {
    id,
    slug,
    shown: (locale = 'en') =>
      api.request.get(`/api/v1/content/announcement/${slug}?locale=${locale}`),
    save: (version: number, next: object) =>
      call(api, 'put', `/content/${id}`, cookie).send({ version, values: next }),
    publish: (version: number, times: object = {}) =>
      post(`/content/${id}/publish`, { version, ...times }),
  };
}

it('AC-B-10: publishes an entry in English and Arabic, later, until an end, and goes back', async () => {
  const text = { en: { title: 'New shop', body: 'Come in' }, ar: { title: 'متجر جديد' } };
  const entry = await add(text);
  expect((await entry.shown()).status).toBe(404);

  const planned = await entry.publish(1, { publishAt: inDays(2), expireAt: inDays(4) });
  expect(planned.body).toMatchObject({ state: 'scheduled', publishedVersion: 1 });
  expect((await entry.shown()).status).toBe(404);

  api.wait(2.5 * DAY);
  cookie = (await enter(api, 'editor')).cookie;
  expect((await entry.shown()).body).toMatchObject({ fields: { title: 'New shop' } });
  expect((await entry.shown('ar')).body).toMatchObject({
    locale: 'ar',
    fallbackFields: ['body'],
    fields: { title: 'متجر جديد', body: 'Come in' },
  });

  await entry.save(1, { en: { title: 'Wrong' } });
  await entry.publish(2, { expireAt: inDays(1.5) });
  expect((await entry.shown()).body).toMatchObject({ fields: { title: 'Wrong', body: null } });

  await post(`/content/${entry.id}/restore`, { version: 2, number: 1 });
  expect((await entry.shown()).body).toMatchObject({ fields: { title: 'Wrong' } });
  await entry.publish(3, { expireAt: inDays(1.5) });
  expect((await entry.shown('ar')).body).toMatchObject({ fields: { title: 'متجر جديد' } });

  api.wait(2 * DAY);
  cookie = (await enter(api, 'editor')).cookie;
  expect((await entry.shown()).status).toBe(404);
  expect(await read(entry.id)).toMatchObject({ state: 'ended' });
});

it('keeps a saved text away from the app until it is published', async () => {
  const entry = await add();
  await entry.publish(1);
  const before = (await entry.shown()).body as Shown;
  await entry.save(1, { en: { title: 'Changed' } });
  expect((await entry.shown()).body).toEqual(before);
  expect(await read(entry.id)).toMatchObject({ state: 'live', hasChanges: true, title: 'Changed' });
});

it('leaves a corrected entry in its place', async () => {
  const entry = await add();
  await entry.publish(1);
  const before = (await entry.shown()).body as Shown;
  api.wait(60);
  await entry.save(1, { en: { title: 'Corrected' } });
  await entry.publish(2);
  const after = (await entry.shown()).body as Shown;
  expect(after.fields).toMatchObject({ title: 'Corrected' });
  expect(after.publishedAt).toBe(before.publishedAt);
});

it('refuses to save over or publish a version that the editor has not seen', async () => {
  const entry = await add();
  expect((await entry.save(1, { en: { title: 'Mine' } })).status).toBe(200);
  expect((await entry.save(1, { en: { title: 'Theirs' } })).status).toBe(409);
  expect((await entry.publish(1)).status).toBe(409);
  expect(await read(entry.id)).toMatchObject({ version: 2, title: 'Mine' });
});

it('gives one of two editors who save at once a 409', async () => {
  const entry = await add();
  const replies = await Promise.all(
    ['A', 'B'].map((title) => entry.save(1, { en: { title } }).then(({ status }) => status)),
  );
  expect(replies.sort()).toEqual([200, 409]);
});

it('treats empty as not translated', async () => {
  const entry = await add({ en: { title: 'Hello', body: 'Text' }, ar: { title: ' ', body: '' } });
  await entry.publish(1);
  expect((await entry.shown('ar')).body).toMatchObject({
    availableLocales: ['en'],
    fields: { title: 'Hello', body: 'Text' },
  });
});

it('needs the required fields in English to publish, not to save', async () => {
  const entry = await add({ ar: { title: 'مرحبًا' } });
  const reply = await entry.publish(1);
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path: 'values.en.title' }] });
});

it('cannot plan a change for an entry that people see', async () => {
  const entry = await add();
  await entry.publish(1);
  const reply = await entry.publish(1, { publishAt: inDays(1) });
  expect(reply.body).toMatchObject({ status: 400, errors: [{ path: 'publishAt' }] });
  expect((await entry.shown()).status).toBe(200);
});

it.each([-1, 0.5])('refuses an end before the start (%s days)', async (end) => {
  const entry = await add();
  const reply = await entry.publish(1, { publishAt: inDays(1), expireAt: inDays(end) });
  expect(reply.body).toMatchObject({ status: 400, errors: [{ path: 'expireAt' }] });
});

it('takes an entry out of the app, and only then deletes it', async () => {
  const entry = await add();
  await entry.publish(1);
  const remove = () => call(api, 'delete', `/content/${entry.id}`, cookie);
  expect((await remove()).status).toBe(409);
  await post(`/content/${entry.id}/unpublish`, {});
  expect((await entry.shown()).status).toBe(404);
  expect(await read(entry.id)).toMatchObject({
    state: 'draft',
    values: { en: { title: 'Hello' } },
  });
  expect((await post(`/content/${entry.id}/unpublish`, {})).status).toBe(409);
  expect((await remove()).status).toBe(200);
  expect(await api.db.orm.public.ContentVersion.first({ entryId: entry.id })).toBeNull();
});

it('lists the versions with their authors', async () => {
  const entry = await add();
  await entry.publish(1);
  await entry.save(1, { en: { title: 'Second' } });
  const reply = await call(api, 'get', `/content/${entry.id}/versions`, cookie);
  expect(reply.body).toMatchObject({
    total: 2,
    items: [
      { number: 2, title: 'Second', savedBy: 'The editor', published: false },
      { number: 1, title: 'Hello', published: true },
    ],
  });
});

it('shows the texts of an old version', async () => {
  const entry = await add();
  await entry.save(1, { en: { title: 'Second' } });
  const version = (number: number) =>
    call(api, 'get', `/content/${entry.id}/versions/${number}`, cookie);
  expect((await version(1)).body).toMatchObject({
    number: 1,
    published: false,
    values: { en: { title: 'Hello' } },
  });
  expect((await version(3)).status).toBe(404);
});

it.each([
  ['an unknown field', { en: { headline: 'x' } }, 'values.en.headline'],
  ['a field that every object has', { en: { constructor: 'x' } }, 'values.en.constructor'],
  ['two lines in a text', { en: { title: 'a\nb' } }, 'values.en.title'],
  ['a link that the app hides', { ar: { ctaUrl: 'javascript:alert(1)' } }, 'values.ar.ctaUrl'],
  ['a picture nobody uploaded', { en: { image: { media: 'no.png' } } }, 'values.en.image'],
])('refuses %s', async (_name, values, path) => {
  const reply = await post('/content', { type: 'announcement', slug: 'wrong', values });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path }] });
});

it.each(['123', 'Upper', 'a--b', 'a/b'])('refuses the slug %s', async (slug) => {
  expect((await post('/content', { type: 'announcement', slug, values: {} })).status).toBe(400);
});

it('refuses a slug that is taken, and a type that does not exist', async () => {
  const { slug } = await add();
  expect((await post('/content', { type: 'announcement', slug, values: {} })).status).toBe(409);
  expect((await post('/content', { type: 'recipe', slug, values: {} })).status).toBe(404);
});

it('takes a long text in every language', async () => {
  const long = Object.fromEntries(
    ['en', 'ar', 'es', 'de', 'fr'].map((locale) => [locale, { body: 'ن'.repeat(50_000) }]),
  );
  expect(
    (await post('/content', { type: 'announcement', slug: 'long', values: long })).status,
  ).toBe(201);
});

it('writes to the audit log what changed, and not the text', async () => {
  const entry = await add({ en: { title: 'Secret plan' } });
  await entry.save(1, { en: { title: 'Secret plan' }, ar: { title: 'خطة' } });
  await entry.publish(2);
  const rows = await api.db.orm.public.AuditEntry.where({
    target: `content:announcement/${entry.slug}`,
  }).all();
  expect(rows.map(({ action }) => action).sort()).toEqual([
    'content.add',
    'content.publish',
    'content.save',
  ]);
  expect(rows.find(({ action }) => action === 'content.save')?.changes).toEqual({
    version: { from: 1, to: 2 },
    fields: { from: null, to: 'ar.title' },
  });
  expect(JSON.stringify(rows)).not.toContain('Secret');
});
