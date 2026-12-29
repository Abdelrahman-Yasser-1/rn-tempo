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

const gradient = {
  accent: '#ABC123',
  container: '#001122',
  heroFrom: '#123456',
  heroTo: '#abcdef',
};
const theme = {
  id: 'sea',
  name: { en: 'Sea', ar: 'بحر' },
  ink: '#001133',
  spark: '#bbCCdd',
  light: { ...gradient, link: '#112233' },
  dark: { ...gradient, hero: '#223344' },
};

it('AC-13: keeps themes, flags and settings across separate saves', async () => {
  const flags = { newHome: true };
  await save('/flags', { flags });
  await save('/app-config', settings);
  const themes = [theme];
  const reply = await save('/themes', { themes });
  expect(reply.status).toBe(200);
  expect(await whatTheAppReads()).toEqual({ ...settings, flags, themes });

  const changed = { ...settings, maintenance: { enabled: false } };
  await save('/app-config', changed);
  expect(await whatTheAppReads()).toEqual({ ...changed, flags, themes });
  await save('/themes', { themes: [] });
  expect(await whatTheAppReads()).toEqual({ ...changed, flags, themes: [] });
});

it.each([
  ['a bad color', [{ ...theme, ink: 'blue' }]],
  ['a missing English name', [{ ...theme, name: { ar: 'بحر' } }]],
  ['nine themes', Array.from({ length: 9 }, (_, i) => ({ ...theme, id: `sea-${i}` }))],
] as const)('AC-13: refuses %s', async (_case, themes) => {
  expect((await save('/themes', { themes })).status).toBe(400);
});

it('AC-13: names the repeated theme id', async () => {
  const reply = await save('/themes', { themes: [theme, theme] });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ message: 'Duplicate theme id: sea' }] });
});
