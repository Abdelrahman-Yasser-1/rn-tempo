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

const theme = {
  id: 'sea',
  name: { en: 'Sea', ar: 'بحر' },
  ink: '#33193F',
  spark: '#F5B5CB',
  light: {
    accent: '#A955C4',
    link: '#7D3892',
    container: '#F2E6F5',
    heroFrom: '#6B3585',
    heroTo: '#26112F',
  },
  dark: {
    accent: '#D9A2EA',
    container: '#432C4F',
    hero: '#46265A',
    heroFrom: '#744292',
    heroTo: '#341B44',
  },
};

it('AC-14: rejects a whole list with a pale link', async () => {
  const before = await whatTheAppReads();
  const pale = { ...theme, id: 'rose', light: { ...theme.light, link: '#f0e0f0' } };
  const reply = await save('/themes', { themes: [theme, pale] });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({
    errors: expect.arrayContaining([
      expect.objectContaining({ message: 'rose: light: link cannot be read on background' }),
    ]) as unknown,
  });
  expect(await whatTheAppReads()).toEqual(before);
});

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

it('AC-14: refuses invisible or reordered labels', async () => {
  for (const en of ['\u200f', '\u202eSea']) {
    expect((await save('/themes', { themes: [{ ...theme, name: { en } }] })).status).toBe(400);
  }
});

it('AC-13: only writers replace themes and concurrent saves have a continuous audit history', async () => {
  const owner = (await enter(api, 'owner')).cookie;
  const viewer = (await enter(api, 'viewer')).cookie;
  const other = { ...theme, id: 'constructor' };
  await save('/themes', { themes: [] });
  expect((await call(api, 'put', '/themes', viewer).send({ themes: [theme] })).status).toBe(403);
  const replies = await Promise.all([
    save('/themes', { themes: [theme] }),
    call(api, 'put', '/themes', owner).send({ themes: [other] }),
  ]);
  expect(replies.map((reply) => reply.status)).toEqual([200, 200]);
  const last = (await whatTheAppReads()).themes;
  const first = (last as { id: string }[])[0]?.id === theme.id ? [other] : [theme];
  const audit = await call(api, 'get', '/audit', owner);
  const { items } = audit.body as { items: unknown[] };
  expect(items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        action: 'themes.update',
        target: 'app-config',
        changes: { themes: { from: [], to: first } },
      }),
      expect.objectContaining({
        action: 'themes.update',
        target: 'app-config',
        changes: { themes: { from: first, to: last } },
      }),
    ]),
  );
});

it('AC-14: an old saved direction mark cannot block config reads or repairs', async () => {
  const data = {
    ...settings,
    flags: { enabled: true },
    themes: [{ ...theme, name: { en: '\u200f' } }],
  };
  await api.db.orm.public.AppConfig.where({ id: 1 }).updateAll({ data });
  expect(await whatTheAppReads()).toMatchObject({ ...settings, flags: data.flags });
  expect((await save('/themes', { themes: [] })).status).toBe(200);
});
