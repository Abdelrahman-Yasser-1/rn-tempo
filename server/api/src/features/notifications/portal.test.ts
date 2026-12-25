import { afterAll, beforeAll, expect, it } from 'vitest';

import { signIn, type TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';
import { ROLE_PERMISSIONS, ROLES } from '../../contract/admin/roles.ts';

let api: TestApi;
let admin: Awaited<ReturnType<typeof enter>>;

beforeAll(async () => {
  api = await startPortal();
  admin = await enter(api, 'admin');
});
afterAll(() => api.stop());

type Sent = { id: number; readers: number; takenBackAt: string | null; sentBy: string | null };
type Person = Awaited<ReturnType<typeof signIn>>;

const texts = { en: { title: 'Hello', body: 'Welcome' }, ar: { title: 'مرحبًا', body: 'أهلًا' } };
const portal = (method: 'get' | 'post', path = '', body: object = {}) =>
  call(api, method, `/notifications${path}`, admin.cookie).send(body);
const send = async (change: object = {}) =>
  (await portal('post', '', { to: null, topic: 'news', texts, ...change })).body as Sent;
const app = (method: 'get' | 'post' | 'put', path: string, { accessToken }: Person) =>
  api.request[method](`/api/v1/notifications${path}`).set('Authorization', `Bearer ${accessToken}`);
const ids = async (person: Person) =>
  ((await app('get', '', person)).body as { notifications: Sent[] }).notifications.map(
    ({ id }) => id,
  );
const lastEntry = () => api.db.orm.public.AuditEntry.orderBy((row) => row.id.desc()).first();

it('AC-Q-1: sends to everybody with one row, and writes it down', async () => {
  const [one, two] = [await signIn(api), await signIn(api)];
  const before = await api.db.orm.public.Notification.where({ userId: null }).all();
  const reply = await portal('post', '', { to: null, topic: 'news', texts, link: 'items/5' });
  expect(reply.status).toBe(201);
  const { id } = reply.body as Sent;
  expect(reply.body).toEqual({
    id,
    to: null,
    topic: 'news',
    texts,
    link: 'items/5',
    sentBy: 'The admin',
    createdAt: expect.any(String) as string,
    takenBackAt: null,
    readers: 0,
  });
  expect(await ids(one)).toEqual([id]);
  expect(await ids(two)).toEqual([id]);
  const after = await api.db.orm.public.Notification.where({ userId: null }).all();
  expect(after).toHaveLength(before.length + 1);
  expect(await lastEntry()).toMatchObject({
    action: 'notification.send',
    target: `notification:${id}`,
    changes: { to: { from: null, to: 'everybody' }, topic: { from: null, to: 'news' } },
  });
});

it('sends to one person, and names them in the log only by number', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const sent = await send({ to: me.id, topic: 'account' });
  expect(sent).toMatchObject({ to: { id: me.id, name: 'Nour Adel', email: me.email } });
  expect(await ids(me)).toContain(sent.id);
  expect(await ids(other)).not.toContain(sent.id);
  const entry = await lastEntry();
  expect(entry?.changes).toMatchObject({ to: { from: null, to: `user:${me.id}` } });
  expect(JSON.stringify(entry)).not.toMatch(/Nour|@example|Hello|Welcome/);
});

it('lists what was sent, the newest first, with the number of people who read it', async () => {
  const [one, two] = [await signIn(api), await signIn(api)];
  const first = await send();
  const second = await send();
  for (const person of [one, two]) {
    await app('post', `/${first.id}/read`, person);
  }
  // Removed without reading. That is not a reader.
  await api.db.orm.public.NotificationReceipt.create({
    userId: one.id,
    notificationId: second.id,
    removedAt: new Date(),
  });
  const { items, pageSize } = (await portal('get')).body as { items: Sent[]; pageSize: number };
  expect(pageSize).toBe(20);
  expect(items.slice(0, 2).map(({ id, readers }) => [id, readers])).toEqual([
    [second.id, 0],
    [first.id, 2],
  ]);
  expect((await portal('get', `/${first.id}`)).body).toMatchObject({ id: first.id, readers: 2 });
});

it('takes one back from every phone, once', async () => {
  const me = await signIn(api);
  const { id } = await send();
  const reply = await portal('post', `/${id}/take-back`);
  expect(reply.status).toBe(200);
  expect(reply.body).toMatchObject({ id, takenBackAt: api.now().toISOString() });
  expect(await ids(me)).not.toContain(id);
  expect(await lastEntry()).toMatchObject({
    action: 'notification.take-back',
    target: `notification:${id}`,
  });
  expect((await portal('post', `/${id}/take-back`)).status).toBe(409);
});

it('does not show what the API sent by itself', async () => {
  const me = await signIn(api);
  const { id } = await api.db.orm.public.Notification.create({
    userId: me.id,
    topic: 'account',
    texts,
    automatic: true,
  });
  const { items } = (await portal('get')).body as { items: Sent[] };
  expect(items.map((item) => item.id)).not.toContain(id);
  expect((await portal('get', `/${id}`)).status).toBe(404);
  expect((await portal('post', `/${id}/take-back`)).status).toBe(404);
});

it('keeps what a deleted admin sent, without the name', async () => {
  const { id } = await send();
  const row = await api.db.orm.public.Notification.first({ id });
  await api.db.orm.public.Notification.where({ id }).updateAll({ adminId: null });
  expect(row?.adminId).toBe(admin.id);
  const gone = await enter(api, 'admin');
  await api.db.orm.public.Notification.where({ id }).updateAll({ adminId: gone.id });
  await api.db.orm.public.Admin.where({ id: gone.id }).deleteAll();
  expect((await portal('get', `/${id}`)).body).toMatchObject({ id, sentBy: null });
});

it('says how many people get it', async () => {
  const people = async (query: string) =>
    ((await portal('get', `/audience?${query}`)).body as { people: number }).people;
  const [me, off, disabled] = [await signIn(api), await signIn(api), await signIn(api)];
  const [news, account] = [await people('topic=news'), await people('topic=account')];
  await app('put', '/settings', off).send({ news: false });
  expect(await people('topic=news')).toBe(news - 1);
  await api.db.orm.public.User.where({ id: disabled.id }).updateAll({ disabledAt: new Date() });
  expect(await people('topic=news')).toBe(news - 2);
  expect(await people('topic=account')).toBe(account - 1);
  expect(await people(`topic=news&to=${me.id}`)).toBe(1);
  expect(await people(`topic=news&to=${off.id}`)).toBe(0);
  expect(await people(`topic=account&to=${off.id}`)).toBe(1);
  expect(await people(`topic=account&to=${disabled.id}`)).toBe(0);
});

const valid = { to: null, topic: 'news', texts, link: null };
it.each([
  ['a link to a website', { ...valid, link: 'https://example.com' }],
  ['a link to another host', { ...valid, link: '//example.com' }],
  ['a link with a scheme', { ...valid, link: 'javascript:alert(1)' }],
  ['a link that goes up', { ...valid, link: '../items' }],
  ['a link with a query', { ...valid, link: 'items?x=1' }],
  ['a link that is too long', { ...valid, link: 'a'.repeat(201) }],
  ['no English text', { ...valid, texts: { ar: texts.ar } }],
  ['a title without a text', { ...valid, texts: { ...texts, de: { title: 'Hallo', body: ' ' } } }],
  ['a language that the app does not have', { ...valid, texts: { ...texts, it: texts.en } }],
  ['an unknown topic', { ...valid, topic: 'ads' }],
  ['nobody named', { topic: 'news', texts }],
])('refuses %s with 400', async (_name, body) => {
  expect((await portal('post', '', body)).status).toBe(400);
});

it('answers 422 when the person does not exist', async () => {
  const reply = await portal('post', '', { ...valid, to: 987_654 });
  expect(reply.status).toBe(422);
  expect(reply.body).toMatchObject({ errors: [{ path: 'to' }] });
});

it('shows names only to roles that may see people', () => {
  for (const role of ROLES) {
    const may = ROLE_PERMISSIONS[role];
    if (may.includes('notifications:read') || may.includes('notifications:send')) {
      expect(may).toContain('users:read');
    }
  }
});
