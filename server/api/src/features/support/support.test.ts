import { afterAll, beforeAll, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;

beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

type Tokens = Readonly<{ accessToken: string }>;

const send = ({ accessToken }: Tokens, body: object) =>
  api.request
    .post('/api/v1/support/messages')
    .set('Authorization', `Bearer ${accessToken}`)
    .send(body);
const message = { topic: 'bug', message: 'It stops when I open the list.' };
const from = (userId: number) => api.db.orm.public.SupportMessage.where({ userId }).all();

it('AC-Q-1: keeps what a person writes, as an open message', async () => {
  const person = await signIn(api);
  const reply = await send(person, { topic: 'idea', message: '  <b>Dark</b> mode\nplease  ' });
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ success: true });
  const [kept, ...more] = await from(person.id);
  expect(more).toEqual([]);
  expect(kept).toMatchObject({
    topic: 'idea',
    message: '<b>Dark</b> mode\nplease',
    closedAt: null,
    closedById: null,
  });
});

it.each([
  ['a topic that is not on the list', { ...message, topic: 'sales' }, 'topic'],
  ['nothing but spaces', { ...message, message: ' \n ' }, 'message'],
  ['more than 2,000 characters', { ...message, message: 'x'.repeat(2001) }, 'message'],
  ['a character that the database cannot keep', { ...message, message: 'a\u0000b' }, 'message'],
])('refuses %s', async (_name, body, path) => {
  const person = await signIn(api);
  const reply = await send(person, body);
  expect(reply.status).toBe(400);
  expect((reply.body as { errors: { path: string }[] }).errors[0]?.path).toBe(path);
  expect(await from(person.id)).toEqual([]);
});

it('takes 2,000 characters', async () => {
  const person = await signIn(api);
  expect((await send(person, { ...message, message: 'x'.repeat(2000) })).status).toBe(200);
});

it('is only for people who are signed in', async () => {
  expect((await send({ accessToken: 'wrong' }, message)).status).toBe(401);
});

it('allows five in an hour for each person, on all their phones together', async () => {
  const account = await signIn(api);
  const secondPhone = (
    await api.request
      .post('/api/v1/auth/login')
      .send({ username: account.username, password: account.password })
  ).body as Tokens;
  // Same address as everybody else in this file: only the person counts.
  const neighbour = await signIn(api);
  for (const phone of [account, secondPhone, account, secondPhone, account]) {
    expect((await send(phone, message)).status).toBe(200);
  }
  const refused = await send(secondPhone, message);
  expect(refused.status).toBe(429);
  const wait = Number(refused.headers['retry-after']);
  expect(wait).toBeGreaterThan(3500);
  expect(wait).toBeLessThanOrEqual(3600);
  expect((await send(neighbour, message)).status).toBe(200);
  expect(await from(account.id)).toHaveLength(5);
});
