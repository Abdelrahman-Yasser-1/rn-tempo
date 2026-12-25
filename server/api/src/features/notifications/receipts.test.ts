import { afterEach, beforeEach, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

type Item = { id: number; title: string; read: boolean };
type Person = Awaited<ReturnType<typeof signIn>>;

const send = (title: string, change: object = {}) =>
  api.db.orm.public.Notification.create({
    topic: 'news',
    texts: { en: { title, body: 'Text' } },
    ...change,
  });

const call = (method: 'get' | 'post' | 'delete', path: string, { accessToken }: Person) =>
  api.request[method](`/api/v1/notifications${path}`).set('Authorization', `Bearer ${accessToken}`);

const list = async (person: Person) =>
  ((await call('get', '', person)).body as { notifications: Item[] }).notifications;

const unread = async (person: Person) =>
  ((await call('get', '/unread-count', person)).body as { unread: number }).unread;

const receipts = (userId: number) => api.db.orm.public.NotificationReceipt.where({ userId }).all();

it('AC-Q-1: counts what is not read yet', async () => {
  await send('Before the account');
  const [me, other] = [await signIn(api), await signIn(api)];
  await send('For all');
  await send('For me', { userId: me.id });
  await send('For somebody else', { userId: other.id });
  await send('A mistake', { takenBackAt: new Date() });
  const reply = await call('get', '/unread-count', me);
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ unread: 2 });
});

it('marks one as read, for this person only, and as often as they like', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const { id } = await send('For all');
  await send('Second');
  for (let count = 0; count < 2; count += 1) {
    const reply = await call('post', `/${id}/read`, me);
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ success: true });
  }
  expect((await list(me)).map(({ read }) => read)).toEqual([false, true]);
  expect(await unread(me)).toBe(1);
  expect(await unread(other)).toBe(2);
});

it('keeps the time of the first reading', async () => {
  const me = await signIn(api);
  const { id } = await send('For all');
  await call('post', `/${id}/read`, me);
  const [first] = await receipts(me.id);
  api.wait(60);
  await call('post', `/${id}/read`, me);
  expect(await receipts(me.id)).toEqual([first]);
});

it('marks all as read, and only what is there now', async () => {
  const me = await signIn(api);
  const { id } = await send('One');
  await send('Two', { userId: me.id });
  await call('post', `/${id}/read`, me);
  const reply = await call('post', '/read-all', me);
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ success: true });
  expect(await unread(me)).toBe(0);
  await send('Three');
  expect(await unread(me)).toBe(1);
});

it('marks all as read on two devices at the same time', async () => {
  const me = await signIn(api);
  for (let count = 0; count < 5; count += 1) {
    await send('Many');
  }
  const replies = await Promise.all([1, 2, 3].map(() => call('post', '/read-all', me)));
  expect(replies.map(({ status }) => status)).toEqual([200, 200, 200]);
  expect(await receipts(me.id)).toHaveLength(5);
});

it('marks more than one batch as read', async () => {
  const me = await signIn(api);
  const row = { topic: 'news', texts: { en: { title: 'Many', body: 'Text' } } };
  await api.db.orm.public.Notification.createAndCount(Array.from({ length: 1001 }, () => row));
  await call('post', '/read-all', me);
  expect(await unread(me)).toBe(0);
});

it('removes one for this person only, and as often as they like', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const { id } = await send('For all');
  for (let count = 0; count < 2; count += 1) {
    const reply = await call('delete', `/${id}`, me);
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ success: true });
  }
  expect(await list(me)).toEqual([]);
  expect(await unread(me)).toBe(0);
  expect(await list(other)).toHaveLength(1);
});

it('remembers that a removed one was read', async () => {
  const me = await signIn(api);
  const { id } = await send('For all');
  await call('post', `/${id}/read`, me);
  await call('delete', `/${id}`, me);
  expect(await receipts(me.id)).toEqual([
    { userId: me.id, notificationId: id, readAt: api.now(), removedAt: api.now() },
  ]);
});

it('answers 404 for reading one that was just taken back or removed', async () => {
  const me = await signIn(api);
  const [back, removed] = [await send('A mistake'), await send('Removed')];
  await api.db.orm.public.Notification.where({ id: back.id }).updateAll({
    takenBackAt: new Date(),
  });
  await call('delete', `/${removed.id}`, me);
  expect((await call('post', `/${back.id}/read`, me)).status).toBe(404);
  expect((await call('post', `/${removed.id}/read`, me)).status).toBe(404);
  // The row on the phone is out of date. Swiping it away must not end in an error.
  expect((await call('delete', `/${back.id}`, me)).status).toBe(200);
});

it('answers 404 for what this person never got, and writes nothing', async () => {
  const old = await send('Before the account');
  const [me, other] = [await signIn(api), await signIn(api)];
  const { id } = await send('For somebody else', { userId: other.id });
  for (const wrong of [id, old.id, 987_654]) {
    expect((await call('post', `/${wrong}/read`, me)).status).toBe(404);
    expect((await call('delete', `/${wrong}`, me)).status).toBe(404);
  }
  expect(await receipts(me.id)).toEqual([]);
  expect(await unread(other)).toBe(1);
});

it.each([
  ['get', '/unread-count'],
  ['post', '/1/read'],
  ['post', '/read-all'],
  ['delete', '/1'],
] as const)('needs a session: %s %s', async (method, path) => {
  expect((await api.request[method](`/api/v1/notifications${path}`)).status).toBe(401);
});
