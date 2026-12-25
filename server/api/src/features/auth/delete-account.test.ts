import { afterEach, beforeEach, expect, it } from 'vitest';

import { register, signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

const remove = (token: string, password: string) =>
  api.request
    .post('/api/v1/auth/delete-account')
    .set('Authorization', `Bearer ${token}`)
    .send({ password });

const me = async (token: string) =>
  (await api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status;

const login = async (username: string, password: string) =>
  (await api.request.post('/api/v1/auth/login').send({ username, password })).status;

it('removes the person, their sessions and their codes', async () => {
  const { id, email, username, password, accessToken, refreshToken } = await signIn(api);
  const reply = await remove(accessToken, password);
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ success: true });
  const { User, Session, OneTimeCode } = api.db.orm.public;
  expect(await User.first({ id })).toBeNull();
  expect(await Session.where({ userId: id }).all()).toEqual([]);
  expect(await OneTimeCode.where({ target: email }).all()).toEqual([]);
  expect(await me(accessToken)).toBe(401);
  const refresh = await api.request.post('/api/v1/auth/refresh').send({ refreshToken });
  expect(refresh.status).toBe(401);
  expect(await login(username, password)).toBe(401);
});

it('AC-Q-1: removes what was sent to the person, and what they read', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const { Notification, NotificationReceipt } = api.db.orm.public;
  const row = { topic: 'news', texts: { en: { title: 'Hello', body: 'Text' } } };
  const own = await Notification.create({ ...row, userId: me.id });
  const all = await Notification.create(row);
  for (const person of [me, other]) {
    await NotificationReceipt.create({ userId: person.id, notificationId: all.id });
  }
  await NotificationReceipt.create({ userId: me.id, notificationId: own.id });
  await remove(me.accessToken, me.password);
  // Without the person, a message to one must not turn into a message to everybody.
  expect((await Notification.all()).map(({ id }) => id)).toEqual([all.id]);
  expect((await NotificationReceipt.all()).map(({ userId }) => userId)).toEqual([other.id]);
});

it('removes what the person wrote to the team', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const { SupportMessage } = api.db.orm.public;
  for (const { id } of [me, other]) {
    await SupportMessage.create({ userId: id, topic: 'bug', message: 'It stops' });
  }
  await remove(me.accessToken, me.password);
  expect((await SupportMessage.all()).map(({ userId }) => userId)).toEqual([other.id]);
});

it('leaves everybody else alone', async () => {
  const { accessToken, password } = await signIn(api);
  const other = await signIn(api);
  await remove(accessToken, password);
  expect(await me(other.accessToken)).toBe(200);
  expect(await api.db.orm.public.OneTimeCode.first({ target: other.email })).not.toBeNull();
});

it('frees the username and the address', async () => {
  const { accessToken, username, email, password } = await signIn(api);
  await remove(accessToken, password);
  expect((await register(api, { username, email })).id).toBeGreaterThan(0);
});

it('answers 422 and keeps the account when the password is wrong', async () => {
  const { username, password, accessToken } = await signIn(api);
  const reply = await remove(accessToken, 'wrong-horse-9');
  expect(reply.status).toBe(422);
  expect(reply.body).toMatchObject({ errors: [{ path: 'password' }] });
  expect(await login(username, password)).toBe(200);
});

it('needs a session', async () => {
  expect((await remove('', 'whatever-1')).status).toBe(401);
});

it('counts wrong passwords together with the ones of a change', async () => {
  const { password, accessToken } = await signIn(api);
  for (let count = 0; count < 5; count += 1) {
    await remove(accessToken, 'wrong-horse-9');
    await api.request
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentPassword: 'wrong-horse-9', password: 'new-horse-22' });
  }
  expect((await remove(accessToken, password)).status).toBe(429);
});
