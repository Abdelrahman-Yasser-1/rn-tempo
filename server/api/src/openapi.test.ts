import { expect, it } from 'vitest';

import { startApi } from '../test/api.ts';
import { adminEndpoints } from './contract/admin/index.ts';
import { endpoints } from './contract/index.ts';
import { createOpenApi } from './openapi.ts';

it('describes every endpoint', () => {
  const operations = Object.values(createOpenApi().paths ?? {}).flatMap((path) =>
    Object.values(path as Record<string, { operationId: string }>),
  );
  expect(operations.map(({ operationId }) => operationId).sort()).toEqual(
    [...endpoints, ...adminEndpoints].map(({ id }) => id).sort(),
  );
});

it.each([
  ['dev', {}, 200],
  ['staging', { MAIL_URL: 'smtp://localhost' }, 200],
  ['prod', { MAIL_URL: 'smtp://localhost' }, 404],
])('AC-B-3: in %s the documentation answers %o with %d', async (APP_ENV, extra, status) => {
  const api = await startApi({ APP_ENV, ...extra });
  expect((await api.request.get('/docs/')).status).toBe(status);
  expect((await api.request.get('/openapi.json')).status).toBe(status);
  await api.stop();
});
