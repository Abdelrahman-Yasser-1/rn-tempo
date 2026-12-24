import { afterAll, beforeAll, expect, it } from 'vitest';

import type { TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';

let api: TestApi;
let admin: string;

beforeAll(async () => {
  api = await startPortal();
  admin = (await enter(api, 'admin')).cookie;
});

afterAll(() => api.stop());

const settings = {
  minSupportedVersion: { ios: '1.2.0', android: '1.2.0' },
  latestVersion: { ios: '1.10.0', android: '1.2.0' },
  maintenance: { enabled: true, message: 'Back at 10:00' },
  storeUrls: { ios: 'https://apps.apple.com/app/id1', android: '' },
};
const save = (path: string, body: object) => call(api, 'put', path, admin).send(body);
const whatTheAppReads = async () =>
  (await api.request.get('/api/v1/app-config')).body as Record<string, unknown>;

it('works before anything was saved, also for two people at once', async () => {
  const flags = { newHome: true, 'checkout.v2': false };
  const replies = await Promise.all([
    save('/app-config', settings),
    save('/flags', { flags }),
    save('/app-config', settings),
    save('/flags', { flags }),
  ]);
  expect(replies.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
  expect(await whatTheAppReads()).toEqual({ ...settings, flags });
  expect((await call(api, 'get', '/app-config', admin)).body).toEqual({ ...settings, flags });
});

it('replaces all flags, so that one can be removed', async () => {
  await save('/flags', { flags: { onlyThis: true } });
  expect(await whatTheAppReads()).toMatchObject({ ...settings, flags: { onlyThis: true } });
});

it.each([
  [
    'a version that is none',
    { latestVersion: { ios: '2', android: '1.2.0' } },
    'latestVersion.ios',
  ],
  [
    'a store address without https',
    { storeUrls: { ios: 'http://apps.apple.com', android: '' } },
    'storeUrls.ios',
  ],
  [
    'a minimum that is newer than the latest version',
    { minSupportedVersion: { ios: '1.11.0', android: '1.2.0' } },
    'minSupportedVersion.ios',
  ],
])('refuses %s, because every phone would read it', async (_case, change, path) => {
  const before = await whatTheAppReads();
  const reply = await save('/app-config', { ...settings, ...change });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path }] });
  expect(await whatTheAppReads()).toEqual(before);
});

it.each([[{ 'no spaces': true }], [{ ok: 'yes' }], [{ '': true }]])(
  'refuses the flags %j',
  async (flags) => {
    expect((await save('/flags', { flags })).status).toBe(400);
  },
);
