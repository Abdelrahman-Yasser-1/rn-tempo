import { afterAll, beforeAll, expect, it } from 'vitest';

import { startApi, type TestApi } from '../../../test/api.ts';
import { DEFAULT_APP_CONFIG } from './config.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

const get = () => api.request.get('/api/v1/app-config');

it('blocks nobody before somebody has set it', async () => {
  const reply = await get();
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual(DEFAULT_APP_CONFIG);
  expect(reply.body).not.toHaveProperty('themes');
});

it('returns what is stored', async () => {
  const data = {
    ...DEFAULT_APP_CONFIG,
    maintenance: { enabled: true, message: 'Back soon.' },
    flags: { itemsCreateEnabled: false },
  };
  await api.db.orm.public.AppConfig.create({ id: 1, data });
  expect((await get()).body).toEqual(data);
});
