import { SqlQueryError } from '@prisma/orm-family-sql/errors';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { isDatabaseDown } from '../src/shared/database-errors.ts';
import { startApi, type TestApi } from './api.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.db.close());

it('says 503 while the database is away, and stays up', async () => {
  expect((await api.request.get('/api/v1/health')).status).toBe(200);
  await api.stopDatabase();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reply = await api.request.get('/api/v1/health');
    expect(reply.status).toBe(503);
    expect(reply.body).toMatchObject({ title: 'The service is not available' });
  }
});

it.each([
  ['53300', true],
  ['3D000', true],
  ['23505', false],
])('treats the PostgreSQL error %s as an outage: %s', (sqlState, expected) => {
  expect(isDatabaseDown(new SqlQueryError('refused', { sqlState }))).toBe(expected);
});
