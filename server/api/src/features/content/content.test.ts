import { afterAll, beforeAll, expect, it } from 'vitest';

import { startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;

type Entry = { slug: string; locale: string; fallbackFields: string[]; fields: object };
type Page = { items: Entry[]; nextCursor: string | null };

const DAY = 24 * 3600 * 1000;
const at = (days: number) => new Date(Date.now() + days * DAY);
const get = (path: string) => api.request.get(`/api/v1/content/${path}`);
const slugs = async (path: string) =>
  ((await get(path)).body as Page).items.map(({ slug }) => slug);

beforeAll(async () => {
  api = await startApi();
  const values = {
    en: { title: 'Hello', body: 'Text', ctaUrl: 'https://example.com' },
    ar: { title: 'مرحبًا' },
  };
  const entries = [
    { slug: 'old', publishedAt: at(-3) },
    { slug: 'new', publishedAt: at(-1) },
    { slug: 'draft', publishedAt: null },
    { slug: 'later', publishedAt: at(-1), publishAt: at(2) },
    { slug: 'over', publishedAt: at(-1), expireAt: at(-0.5) },
  ];
  for (const entry of entries) {
    await api.db.orm.public.ContentEntry.create({ type: 'announcement', values, ...entry });
  }
});
afterAll(() => api.stop());

it('lists published entries, the newest first', async () => {
  expect(await slugs('announcement')).toEqual(['new', 'old']);
});

it('follows the schedule', async () => {
  const own = await startApi();
  await own.db.orm.public.ContentEntry.create({
    type: 'announcement',
    slug: 'timed',
    values: { en: { title: 'Timed' } },
    publishedAt: at(-1),
    publishAt: at(1),
    expireAt: at(2),
  });
  const status = async () => (await own.request.get('/api/v1/content/announcement/timed')).status;
  expect(await status()).toBe(404);
  own.wait(1.5 * 24 * 3600);
  expect(await status()).toBe(200);
  own.wait(24 * 3600);
  expect(await status()).toBe(404);
  await own.stop();
});

it('fills missing fields from English and names them', async () => {
  const reply = await get('announcement/new?locale=ar');
  expect(reply.status).toBe(200);
  expect(reply.body).toMatchObject({
    slug: 'new',
    type: 'announcement',
    locale: 'ar',
    availableLocales: ['en', 'ar'],
    fallbackFields: ['body', 'ctaUrl'],
    fields: {
      title: 'مرحبًا',
      body: 'Text',
      image: null,
      ctaLabel: null,
      ctaUrl: 'https://example.com',
    },
  });
});

it('finds an entry by id too', async () => {
  const { id } = (await get('announcement/new')).body as { id: number };
  expect((await get(`announcement/${id}`)).body).toMatchObject({ slug: 'new' });
});

it('pages with a cursor', async () => {
  const first = (await get('announcement?limit=1')).body as Page;
  expect(first.items.map(({ slug }) => slug)).toEqual(['new']);
  const second = (await get(`announcement?limit=1&cursor=${first.nextCursor ?? ''}`)).body as Page;
  expect(second.items.map(({ slug }) => slug)).toEqual(['old']);
  expect(second.nextCursor).toBeNull();
});

it('answers 304 when the app has the latest version', async () => {
  const first = await get('announcement');
  const etag = first.get('ETag') ?? '';
  expect(first.get('Cache-Control')).toBe('no-cache');
  expect((await get('announcement').set('If-None-Match', etag)).status).toBe(304);
});

it('names the locale when it does not know it, so that the app asks for English', async () => {
  const reply = await get('announcement?locale=xx');
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path: 'locale' }] });
});

it.each(['announcement/none', 'announcement/draft', 'recipe', 'constructor'])(
  'answers %s with 404',
  async (path) => {
    expect((await get(path)).status).toBe(404);
  },
);
