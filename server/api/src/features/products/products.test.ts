import { afterAll, beforeAll, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;

type Page = { products: { id: number; title: string }[]; total: number };

const get = (path: string) => api.request.get(`/api/v1${path}`);
const titles = async (path: string) =>
  ((await get(path)).body as Page).products.map(({ title }) => title);

beforeAll(async () => {
  api = await startApi();
  const names = ['Red lamp', 'red chair', 'Blue lamp', 'Save 50%', 'Save 500', 'a_b', 'axb'];
  for (const title of names) {
    await api.db.orm.public.Product.create({ title, description: 'd', price: 9.5, category: 'c' });
  }
});
afterAll(() => api.stop());

it('returns pages and the total', async () => {
  const reply = await get('/products?limit=2&skip=1');
  expect(reply.status).toBe(200);
  expect(reply.body).toMatchObject({ total: 7, skip: 1, limit: 2 });
  expect(await titles('/products?limit=2&skip=1')).toEqual(['red chair', 'Blue lamp']);
  expect(await titles('/products?skip=100')).toEqual([]);
});

it('searches titles without case', async () => {
  expect(await titles('/products/search?q=RED')).toEqual(['Red lamp', 'red chair']);
  const reply = await get('/products/search?q=lamp&limit=1');
  expect(reply.body).toMatchObject({ total: 2, limit: 1 });
});

it.each([
  ['50%', ['Save 50%']],
  ['a_b', ['a_b']],
  ['\\', []],
])('takes %s as plain text', async (q, expected) => {
  expect(await titles(`/products/search?q=${encodeURIComponent(q)}`)).toEqual(expected);
});

it.each([
  ['/products?limit=101', 400],
  ['/products?skip=-1', 400],
  ['/products/abc', 400],
  ['/products/99999999999999999999', 400],
  ['/products/999999', 404],
])('answers %s with %d', async (path, status) => {
  expect((await get(path)).status).toBe(status);
});

it('stores what the app sends, and the list shows it complete', async () => {
  const { accessToken } = await signIn(api);
  // The whole form of the app, with fields that the API does not know.
  const form = {
    title: 'New lamp',
    price: 12.5,
    description: 'Bright',
    category: 'home',
    quantity: 3,
    tags: ['new'],
    availableFrom: '',
    attachment: null,
    pickupLocation: null,
  };
  const add = (body: object) => api.request.post('/api/v1/products/add').send(body);
  expect((await add(form)).status).toBe(401);
  const reply = await add(form).set('Authorization', `Bearer ${accessToken}`);
  expect(reply.status).toBe(201);
  const { id } = reply.body as { id: number };
  const list = (await get('/products/search?q=New%20lamp')).body as Page;
  expect(list.products).toEqual([
    {
      id,
      title: 'New lamp',
      price: 12.5,
      description: 'Bright',
      category: 'home',
      thumbnail: '',
      rating: 0,
      stock: 3,
    },
  ]);
  const wrong = await add({ ...form, price: 0 }).set('Authorization', `Bearer ${accessToken}`);
  expect(wrong.body).toMatchObject({ status: 400, errors: [{ path: 'price' }] });
});
