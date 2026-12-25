import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { signIn, type TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';

let api: TestApi;
let admin: Awaited<ReturnType<typeof enter>>;
let person: Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  api = await startPortal();
  admin = await enter(api, 'support');
  person = await signIn(api);
});
beforeEach(async () => {
  await api.db.orm.public.SupportMessage.where((row) => row.id.gt(0)).deleteAll();
});
afterAll(() => api.stop());

type Message = { id: number; closedAt: string | null; closedBy: string | null };
type List = { items: Message[]; total: number; pageSize: number };

const portal = (method: 'get' | 'post', path = '', cookie = admin.cookie) =>
  call(api, method, `/support/messages${path}`, cookie).send();
const list = async (query = '') => (await portal('get', query)).body as List;
const add = (change: object = {}) =>
  api.db.orm.public.SupportMessage.create({
    userId: person.id,
    topic: 'bug',
    message: 'It stops',
    ...change,
  });
const lastEntry = () => api.db.orm.public.AuditEntry.orderBy((row) => row.id.desc()).first();

it('AC-Q-1: shows a message with the person who wrote it', async () => {
  const { id } = await add({ message: '<b>Hello</b>\nyou' });
  const reply = await portal('get', `/${id}`);
  expect(reply.status).toBe(200);
  const expected = {
    id,
    from: { id: person.id, name: 'Nour Adel', email: person.email },
    topic: 'bug',
    message: '<b>Hello</b>\nyou',
    createdAt: expect.any(String) as string,
    closedAt: null,
    closedBy: null,
  };
  expect(reply.body).toEqual(expected);
  expect(await list()).toEqual({ items: [expected], total: 1, pageSize: 20 });
});

it('lists the newest first, in pages, and filters by state and topic', async () => {
  const rows = [];
  for (let index = 0; index < 22; index += 1) {
    rows.push(await add());
  }
  const done = await add({ topic: 'idea', closedAt: new Date() });
  const idea = await add({ topic: 'idea' });
  const newestFirst = [idea, done, ...rows.toReversed()].map(({ id }) => id);
  const ids = async (query: string) => (await list(query)).items.map(({ id }) => id);

  expect(await ids('')).toEqual(newestFirst.slice(0, 20));
  expect(await ids('?page=2')).toEqual(newestFirst.slice(20));
  expect(await ids('?state=done')).toEqual([done.id]);
  expect(await ids('?topic=idea')).toEqual([idea.id, done.id]);
  expect(await ids('?topic=idea&state=open')).toEqual([idea.id]);
  expect((await list('?state=open')).total).toBe(23);
  expect((await list('')).total).toBe(24);
  expect((await portal('get', '?state=lost')).status).toBe(400);
});

it('marks as done and opens again, and writes both down without the text', async () => {
  const { id } = await add();
  const closed = await portal('post', `/${id}/close`);
  expect(closed.status).toBe(200);
  expect(closed.body).toMatchObject({ id, closedAt: api.now().toISOString() });
  expect((closed.body as Message).closedBy).toBe('The support');
  const entry = await lastEntry();
  expect(entry).toMatchObject({ action: 'support.close', target: `support:${id}` });
  expect(JSON.stringify(entry)).not.toContain('It stops');

  const opened = await portal('post', `/${id}/reopen`);
  expect(opened.body).toMatchObject({ id, closedAt: null, closedBy: null });
  expect(await lastEntry()).toMatchObject({ action: 'support.reopen', target: `support:${id}` });
});

it('tells the second of two admins that it is already so', async () => {
  const { id } = await add();
  expect((await portal('post', `/${id}/reopen`)).status).toBe(409);
  await portal('post', `/${id}/close`);
  const entry = await lastEntry();
  expect((await portal('post', `/${id}/close`)).status).toBe(409);
  expect((await lastEntry())?.id).toBe(entry?.id);
});

it('answers 404 for a message that is not there', async () => {
  for (const [method, path] of [
    ['get', '/999999'],
    ['post', '/999999/close'],
    ['post', '/999999/reopen'],
  ] as const) {
    expect((await portal(method, path)).status).toBe(404);
  }
});

it('stays done, without a name, when that admin is gone', async () => {
  const other = await enter(api, 'admin');
  const { id } = await add();
  await portal('post', `/${id}/close`, other.cookie);
  await api.db.orm.public.Admin.where({ id: other.id }).deleteAll();
  const reply = await portal('get', `/${id}`);
  expect(reply.body).toMatchObject({ closedAt: expect.any(String) as string, closedBy: null });
});
