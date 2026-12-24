import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { startApi, type TestApi } from '../../../../test/api.ts';
import { call, enter, portalEnv } from '../../../../test/portal.ts';
// What Strapi 5.67.0 answered, with an entry in English and Arabic and a French draft.
import recorded from '../../../../test/strapi-announcements.json' with { type: 'json' };

const TOKEN = 't'.repeat(40);
const ADMIN = 'https://cms.example.com/admin';
const PICTURE = 'photo_shop_4b5523e421.jpg';

type Item = { id: number; slug: string; fields: Record<string, unknown> };
type Page = { items: Item[]; nextCursor: string | null };

let api: TestApi;
let asked: { url: URL; token: string | undefined }[];
let answer: (url: URL, response: ServerResponse) => void;
let closeStrapi: () => Promise<void>;

const json = (body: unknown) => (_url: URL, response: ServerResponse) => {
  response.setHeader('content-type', 'application/json').end(JSON.stringify(body));
};
const pageOf = (data: unknown[], total = data.length) =>
  json({ data, meta: { pagination: { start: 0, limit: 20, total } } });
const get = (path: string) => api.request.get(`/api/v1/${path}`);
const query = () => Object.fromEntries(asked.at(-1)?.url.searchParams ?? []);

beforeEach(async () => {
  asked = [];
  answer = json(recorded);
  const strapi = createServer((request, response) => {
    const url = new URL(request.url ?? '', 'http://strapi');
    asked.push({ url, token: request.headers.authorization });
    answer(url, response);
  });
  await new Promise<void>((resolve) => strapi.listen(0, '127.0.0.1', resolve));
  closeStrapi = () =>
    new Promise((resolve) => {
      strapi.close(() => {
        resolve();
      });
      strapi.closeAllConnections();
    });
  api = await startApi({
    ...portalEnv,
    CMS_SOURCE: 'strapi',
    STRAPI_URL: `http://127.0.0.1:${(strapi.address() as AddressInfo).port}`,
    STRAPI_TOKEN: TOKEN,
    STRAPI_ADMIN_URL: ADMIN,
  });
});
afterEach(async () => {
  await api.stop();
  await closeStrapi();
});

it.each(['en', 'ar', 'fr'])('AC-B-13: answers in %s like the built-in content', async (locale) => {
  const builtIn = await startApi();
  await builtIn.db.orm.public.ContentEntry.create({
    type: 'announcement',
    slug: 'new-shop',
    publishedAt: new Date(),
    values: {
      en: {
        title: 'New shop',
        body: 'Come and **see**',
        image: { media: PICTURE, alt: 'A shop', width: 1200, height: 814 },
        ctaLabel: 'Look',
        ctaUrl: 'https://example.com',
      },
      ar: { title: 'متجر جديد' },
    },
  });
  const path = `/api/v1/content/announcement?locale=${locale}`;
  const own = { id: 0, updatedAt: '', publishedAt: '' };
  const read = async ({ request }: TestApi) => {
    const reply = await request.get(path).set('Host', 'api.example.com');
    const { items, nextCursor } = reply.body as Page;
    return { nextCursor, items: items.map((item) => ({ ...item, ...own })) };
  };
  const expected = await read(builtIn);
  expect(expected.items).toHaveLength(1);
  expect(await read(api)).toEqual(expected);
  await builtIn.stop();
});

it('asks for what is published, with the token', async () => {
  await get('content/announcement?limit=100&cursor=100');
  expect(asked[0]?.token).toBe(`Bearer ${TOKEN}`);
  expect(asked[0]?.url.pathname).toBe('/api/announcements');
  expect(query()).toMatchObject({
    status: 'published',
    locale: 'en',
    'pagination[start]': '100',
    'pagination[limit]': '100',
  });
});

it('knows whether there is a next page', async () => {
  answer = pageOf(recorded.data, 3);
  const cursor = async (path: string) => ((await get(path)).body as Page).nextCursor;
  expect(await cursor('content/announcement?limit=1')).toBe('1');
  expect(await cursor('content/announcement?limit=1&cursor=2')).toBeNull();
});

it('finds one entry by its slug or its id', async () => {
  expect((await get('content/announcement/new-shop')).body).toMatchObject({ slug: 'new-shop' });
  expect(query()).toMatchObject({ 'filters[$or][0][slug][$eq]': 'new-shop' });
  await get('content/announcement/4');
  expect(query()).toMatchObject({ 'filters[$or][1][id][$eq]': '4' });
  answer = pageOf([]);
  expect((await get('content/announcement/other')).status).toBe(404);
});

it.each(['order', 'constructor', '..%2Fusers'])('never asks for the type %s', async (type) => {
  expect((await get(`content/${type}`)).status).toBe(404);
  expect(asked).toHaveLength(0);
});

it('leaves out languages and values that the app does not know', async () => {
  const [entry] = recorded.data;
  answer = pageOf([
    {
      ...entry,
      ctaUrl: 'javascript:alert(1)',
      secret: 'for the team',
      localizations: [{ ...entry?.localizations[0], locale: 'it' }],
    },
  ]);
  const { items } = (await get('content/announcement')).body as Page;
  expect(items[0]).toMatchObject({ availableLocales: ['en'], fields: { ctaUrl: null } });
  expect(items[0]?.fields).not.toHaveProperty('secret');
});

it('keeps an answer for 30 seconds, and longer while Strapi is down', async () => {
  await get('content/announcement');
  await get('content/announcement?locale=ar');
  expect(asked).toHaveLength(1);
  api.wait(31);
  await get('content/announcement');
  expect(asked).toHaveLength(2);

  answer = (_url, response) => {
    response.writeHead(502).end();
  };
  api.wait(31);
  const old = await get('content/announcement');
  expect(old.status).toBe(200);
  expect((old.body as Page).items).toHaveLength(1);
  expect((await get('content/help-article')).status).toBe(503);
  expect(api.log.join('')).toContain('cannot read strapi');
  expect(api.log.join('')).not.toContain(TOKEN);
  expect((await get('health')).status).toBe(200);
});

it('passes pictures on, but no other file', async () => {
  let type = 'image/jpeg';
  answer = (_url, response) => {
    response.setHeader('content-type', type).end('the picture');
  };
  const picture = await get(`media/${PICTURE}`);
  expect(picture.get('content-type')).toBe('image/jpeg');
  expect(picture.body).toEqual(Buffer.from('the picture'));
  expect(asked[0]?.url.pathname).toBe(`/uploads/${PICTURE}`);
  // The folder is public in Strapi. The token has no business there.
  expect(asked[0]?.token).toBeUndefined();

  type = 'text/html';
  expect((await get(`media/${PICTURE}`)).status).toBe(404);
  const before = asked.length;
  for (const name of ['page.html', 'drawing.svg', '..%2F..%2F.env', '..%2Fapi%2Fx.png']) {
    expect((await get(`media/${name}`)).status).toBe(404);
  }
  expect(asked).toHaveLength(before);
});

it('sends the team to Strapi and has no content endpoints of its own', async () => {
  const { cookie } = await enter(api, 'owner');
  expect((await call(api, 'get', '/session', cookie)).body).toMatchObject({ strapiUrl: ADMIN });
  for (const path of ['/content', '/content-types']) {
    expect((await call(api, 'get', path, cookie)).status).toBe(404);
  }
  expect((await call(api, 'post', '/media', cookie).send({ data: '' })).status).toBe(404);
  const overview = await call(api, 'get', '/overview', cookie);
  expect(overview.status).toBe(200);
  expect(overview.body).not.toHaveProperty('publishedEntries');
});
