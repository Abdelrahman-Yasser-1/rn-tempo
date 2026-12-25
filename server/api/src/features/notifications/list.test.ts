import { afterEach, beforeEach, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

type Item = { id: number; title: string; body: string };
type Page = { notifications: Item[]; next: number | null };
type Person = Awaited<ReturnType<typeof signIn>>;

const texts = (title: string) => ({ en: { title, body: `${title} in full` } });

/** Writes a row the way the portal does. Without a person it goes to everybody. */
const send = (title: string, change: object = {}) =>
  api.db.orm.public.Notification.create({ topic: 'news', texts: texts(title), ...change });

const get = (person: Person, query = '', language = 'en') =>
  api.request
    .get(`/api/v1/notifications${query}`)
    .set('Authorization', `Bearer ${person.accessToken}`)
    .set('Accept-Language', language);

const titles = async (person: Person, query = '') =>
  ((await get(person, query)).body as Page).notifications.map(({ title }) => title);

it('AC-Q-1: lists what was sent to everybody and to this person, the newest first', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const createdAt = new Date(Date.now() + 1000);
  const { id } = await send('For all', { link: 'items/5', createdAt });
  await send('For me', { userId: me.id, topic: 'account' });
  await send('For somebody else', { userId: other.id });
  expect(await titles(me)).toEqual(['For me', 'For all']);
  const reply = await get(me);
  expect(reply.status).toBe(200);
  expect((reply.body as Page).notifications[1]).toEqual({
    id,
    title: 'For all',
    body: 'For all in full',
    link: 'items/5',
    topic: 'news',
    read: false,
    createdAt: createdAt.toISOString(),
  });
  expect((reply.body as Page).next).toBeNull();
});

it('does not show a new account what everybody got before it existed', async () => {
  await send('Old news');
  const me = await signIn(api);
  await send('New news');
  expect(await titles(me)).toEqual(['New news']);
});

it('leaves out what was taken back', async () => {
  const me = await signIn(api);
  await send('A mistake', { takenBackAt: new Date() });
  expect(await titles(me)).toEqual([]);
});

it.each([
  ['ar', 'مرحبًا', 'نص'],
  ['ar-EG,ar;q=0.9,en;q=0.8', 'مرحبًا', 'نص'],
  ['it,ar;q=0.5', 'مرحبًا', 'نص'],
  ['de', 'Hello', 'Text'],
  ['it', 'Hello', 'Text'],
])('answers in the language of the request, or in English: %s', async (language, title, body) => {
  const me = await signIn(api);
  await send('', {
    texts: { en: { title: 'Hello', body: 'Text' }, ar: { title: 'مرحبًا', body: 'نص' } },
  });
  const { notifications } = (await get(me, '', language)).body as Page;
  expect(notifications[0]).toMatchObject({ title, body });
});

it('pages by position: nothing is skipped or repeated while rows come and go', async () => {
  const me = await signIn(api);
  const createdAt = new Date(Date.now() + 1000);
  const rows: number[] = [];
  for (let number = 1; number <= 7; number += 1) {
    // All in the same millisecond.
    rows.push((await send(`Number ${number}`, { createdAt })).id);
  }
  const first = (await get(me, '?limit=3')).body as Page;
  expect(first.notifications.map(({ title }) => title)).toEqual([
    'Number 7',
    'Number 6',
    'Number 5',
  ]);
  expect(first.next).toBe(rows[4]);

  await send('Number 8', { createdAt });
  // The row at the end of the first page goes too: the position must not need it.
  for (const id of [rows[4], rows[6]]) {
    await api.db.orm.public.Notification.where({ id: id ?? 0 }).updateAll({
      takenBackAt: new Date(),
    });
  }
  const second = (await get(me, `?limit=3&before=${first.next}`)).body as Page;
  expect(second.notifications.map(({ title }) => title)).toEqual([
    'Number 4',
    'Number 3',
    'Number 2',
  ]);
  const last = (await get(me, `?limit=3&before=${second.next}`)).body as Page;
  expect(last.notifications.map(({ title }) => title)).toEqual(['Number 1']);
  expect(last.next).toBeNull();
});

it('says that there is no next page when the last one is exactly full', async () => {
  const me = await signIn(api);
  await send('One');
  await send('Two');
  expect(((await get(me, '?limit=2')).body as Page).next).toBeNull();
});

it('gives 20 without a limit', async () => {
  const me = await signIn(api);
  for (let number = 0; number < 21; number += 1) {
    await send('Many');
  }
  expect(await titles(me)).toHaveLength(20);
});

it.each(['limit=0', 'limit=101', 'limit=many', 'before=0', 'before=99999999999'])(
  'refuses %s with 400',
  async (query) => {
    expect((await get(await signIn(api), `?${query}`)).status).toBe(400);
  },
);

it('needs a session', async () => {
  expect((await api.request.get('/api/v1/notifications')).status).toBe(401);
});
