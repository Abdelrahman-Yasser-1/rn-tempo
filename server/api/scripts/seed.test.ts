import { afterAll, beforeAll, expect, it } from 'vitest';

import { startApi, type TestApi } from '../test/api.ts';
import { seedDemo } from './seed-demo.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

it('adds the demo data once, and keeps later edits', async () => {
  const { User, Product, ContentEntry } = api.db.orm.public;
  await seedDemo(api.db, 'dev');
  await User.where({ username: 'emilys' }).updateFirst({ firstName: 'Edited' });
  await seedDemo(api.db, 'dev');
  expect((await User.all()).map(({ firstName }) => firstName)).toEqual(['Edited']);
  expect(await Product.all()).toHaveLength(100);
  expect(await ContentEntry.all()).toHaveLength(3);
  const shown = await api.request.get('/api/v1/content/announcement?locale=ar');
  expect(shown.body).toMatchObject({ items: [{ locale: 'ar' }, {}, {}] });
  const reply = await api.request
    .post('/api/v1/auth/login')
    .send({ username: 'emilys', password: 'emilyspass' });
  expect(reply.status).toBe(200);
});

it('refuses production, where everyone knows the demo password', async () => {
  await expect(seedDemo(api.db, 'prod')).rejects.toThrow('prod');
});
