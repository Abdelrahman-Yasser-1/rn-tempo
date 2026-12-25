import { afterEach, beforeEach, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

type Person = Awaited<ReturnType<typeof signIn>>;

const send = (title: string, change: object = {}) =>
  api.db.orm.public.Notification.create({
    topic: 'news',
    texts: { en: { title, body: 'Text' } },
    ...change,
  });

const get = async (path: string, { accessToken }: Person) =>
  (
    await api.request
      .get(`/api/v1/notifications${path}`)
      .set('Authorization', `Bearer ${accessToken}`)
  ).body as unknown;

const titles = async (person: Person) =>
  ((await get('', person)) as { notifications: { title: string }[] }).notifications.map(
    ({ title }) => title,
  );

const choose = (body: object, { accessToken }: Person) =>
  api.request
    .put('/api/v1/notifications/settings')
    .set('Authorization', `Bearer ${accessToken}`)
    .send(body);

it('AC-Q-1: sends news until the person says no', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  expect(await get('/settings', me)).toEqual({ news: true });
  const reply = await choose({ news: false }, me);
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ news: false });
  expect(await get('/settings', me)).toEqual({ news: false });
  expect(await get('/settings', other)).toEqual({ news: true });
});

it('hides news from the list and the count, and still shows what is about the account', async () => {
  const me = await signIn(api);
  await send('News for all');
  await send('News for me', { userId: me.id });
  await send('Your account', { userId: me.id, topic: 'account' });
  await send('All accounts', { topic: 'account' });
  await choose({ news: false }, me);
  expect(await titles(me)).toEqual(['All accounts', 'Your account']);
  expect(await get('/unread-count', me)).toEqual({ unread: 2 });
});

it('shows news again as it was, and what arrived in between as unread', async () => {
  const me = await signIn(api);
  const { id } = await send('Read before');
  await api.request
    .post(`/api/v1/notifications/${id}/read`)
    .set('Authorization', `Bearer ${me.accessToken}`);
  await choose({ news: false }, me);
  await send('Sent while off');
  // Marks what the person sees, so not the hidden news.
  await api.request
    .post('/api/v1/notifications/read-all')
    .set('Authorization', `Bearer ${me.accessToken}`);
  await choose({ news: true }, me);
  expect(await titles(me)).toEqual(['Sent while off', 'Read before']);
  expect(await get('/unread-count', me)).toEqual({ unread: 1 });
});

it.each([{}, { news: 'no' }])('refuses %j with 400', async (body) => {
  expect((await choose(body, await signIn(api))).status).toBe(400);
});

it.each(['get', 'put'] as const)('needs a session: %s', async (method) => {
  expect((await api.request[method]('/api/v1/notifications/settings')).status).toBe(401);
});
