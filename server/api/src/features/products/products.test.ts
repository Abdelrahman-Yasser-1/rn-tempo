import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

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

describe('sort and filter', () => {
  const add = (title: string, price: number, category: string, rating = 0) =>
    api.db.orm.public.Product.create({ title, description: 'd', price, category, rating });

  beforeAll(async () => {
    await add('Sorted b', 30, 'sorted', 4);
    await add('Sorted a', 10, 'sorted', 4);
    await add('Sorted c', 20, 'sorted', 5);
  });

  it('shows one category, with its own total', async () => {
    const reply = await get('/products?category=sorted&limit=2');
    expect(reply.body).toMatchObject({ total: 3, limit: 2 });
    expect(await titles('/products?category=nothing')).toEqual([]);
  });

  it.each([
    ['sortBy=price', ['Sorted a', 'Sorted c', 'Sorted b']],
    ['sortBy=price&order=desc', ['Sorted b', 'Sorted c', 'Sorted a']],
    ['sortBy=title', ['Sorted a', 'Sorted b', 'Sorted c']],
    // The older one comes first when two are the same, so no row shows on two pages.
    ['sortBy=rating&order=desc', ['Sorted c', 'Sorted b', 'Sorted a']],
  ])('sorts with %s', async (query, expected) => {
    expect(await titles(`/products?category=sorted&${query}`)).toEqual(expected);
  });

  it('sorts and filters a search too', async () => {
    const found = await titles('/products/search?q=sorted&category=sorted&sortBy=price');
    expect(found).toEqual(['Sorted a', 'Sorted c', 'Sorted b']);
  });

  it.each(['sortBy=createdAt', 'sortBy=price&order=up'])('refuses %s', async (query) => {
    expect((await get(`/products?${query}`)).status).toBe(400);
  });

  it('lists every category once, sorted', async () => {
    const reply = await get('/products/category-list');
    expect(reply.status).toBe(200);
    const categories = reply.body as string[];
    expect(categories).toEqual([...new Set(categories)].sort());
    expect(categories).toContain('sorted');
  });
});

describe('change and remove', () => {
  let authorization: string;
  let id: number;

  beforeAll(async () => {
    authorization = `Bearer ${(await signIn(api)).accessToken}`;
  });
  beforeEach(async () => {
    const product = await api.db.orm.public.Product.create({
      title: 'Old lamp',
      description: 'Dim',
      price: 5,
      category: 'home',
      thumbnail: 'https://pictures.example/lamp.png',
      stock: 2,
    });
    id = product.id;
  });

  const change = (path: number | string, body: object) =>
    api.request.put(`/api/v1/products/${path}`).set('Authorization', authorization).send(body);

  it('changes only what was sent', async () => {
    const reply = await change(id, { title: ' New lamp ', stock: 0 });
    expect(reply.status).toBe(200);
    expect(reply.body).toMatchObject({
      id,
      title: 'New lamp',
      stock: 0,
      price: 5,
      category: 'home',
    });
    expect((await get(`/products/${id}`)).body).toEqual(reply.body);
  });

  it('ignores fields that nobody may set', async () => {
    const reply = await change(id, { price: 6, id: 1, rating: 5 });
    expect(reply.body).toMatchObject({ id, price: 6, rating: 0 });
  });

  it.each([{}, { rating: 5 }, { price: 0 }, { title: ' ' }, { stock: -1 }])(
    'refuses %j',
    async (body) => {
      expect((await change(id, body)).status).toBe(400);
      expect((await get(`/products/${id}`)).body).toMatchObject({ title: 'Old lamp', price: 5 });
    },
  );

  it('answers with the removed product, once', async () => {
    const remove = () =>
      api.request.delete(`/api/v1/products/${id}`).set('Authorization', authorization);
    const reply = await remove();
    expect(reply.status).toBe(200);
    expect(reply.body).toMatchObject({ id, title: 'Old lamp' });
    expect((await get(`/products/${id}`)).status).toBe(404);
    expect((await remove()).status).toBe(404);
  });

  it('needs somebody signed in, and a product', async () => {
    expect((await api.request.put(`/api/v1/products/${id}`).send({ price: 1 })).status).toBe(401);
    expect((await api.request.delete(`/api/v1/products/${id}`)).status).toBe(401);
    expect((await change(999_999, { price: 1 })).status).toBe(404);
  });
});
