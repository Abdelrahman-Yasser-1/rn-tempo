import { afterEach, beforeEach, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

// One API for each test: it allows 10 wrong passwords in 15 minutes.
let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

const NEW_PASSWORD = 'new-horse-22';

type Tokens = { accessToken: string; refreshToken: string };

const post = (path: string, body: object, token = '') =>
  api.request.post(`/api/v1/auth/${path}`).set('Authorization', `Bearer ${token}`).send(body);

const change = (token: string, currentPassword: string, password = NEW_PASSWORD) =>
  post('change-password', { currentPassword, password }, token);

const me = async (token: string) =>
  (await api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status;

const login = (username: string, password: string) => post('login', { username, password });

it('changes the password, and answers with tokens that keep this phone signed in', async () => {
  const { username, password, accessToken } = await signIn(api);
  const reply = await change(accessToken, password);
  expect(reply.status).toBe(200);
  const tokens = reply.body as Tokens;
  expect(await me(tokens.accessToken)).toBe(200);
  expect((await post('refresh', { refreshToken: tokens.refreshToken })).status).toBe(200);
  expect((await login(username, password)).status).toBe(401);
  expect((await login(username, NEW_PASSWORD)).status).toBe(200);
});

it('ends every session that was open, also this one', async () => {
  const { username, password, ...phone } = await signIn(api);
  const other = (await login(username, password)).body as Tokens;
  await change(phone.accessToken, password);
  for (const { accessToken, refreshToken } of [phone, other]) {
    expect(await me(accessToken)).toBe(401);
    expect((await post('refresh', { refreshToken })).status).toBe(401);
  }
});

it('answers 422, not 401, when the current password is wrong', async () => {
  const { username, password, accessToken } = await signIn(api);
  const reply = await change(accessToken, 'wrong-horse-9');
  expect(reply.status).toBe(422);
  expect(reply.body).toMatchObject({ errors: [{ path: 'currentPassword' }] });
  expect(await me(accessToken)).toBe(200);
  expect((await login(username, password)).status).toBe(200);
});

it('asks for a password that is as strong as at registration', async () => {
  const { password, accessToken } = await signIn(api);
  const reply = await change(accessToken, password, 'short');
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path: 'password' }, { path: 'password' }] });
});

it('needs a session', async () => {
  expect((await change('', 'whatever-1')).status).toBe(401);
});

it('stops guessing after ten wrong passwords', async () => {
  const { password, accessToken } = await signIn(api);
  for (let count = 0; count < 10; count += 1) {
    expect((await change(accessToken, 'wrong-horse-9')).status).toBe(422);
  }
  expect((await change(accessToken, password)).status).toBe(429);
});

it('tells the person by mail, in the language of the app', async () => {
  const { email, password, accessToken } = await signIn(api);
  api.mails.length = 0;
  await change(accessToken, password).set('Accept-Language', 'ar');
  expect(api.mails).toHaveLength(1);
  expect(api.mails[0]).toMatchObject({ to: email });
  expect(api.mails[0]?.subject).toMatch(/[\u0600-\u06FF]/);
  expect(api.mails[0]?.text).not.toContain(NEW_PASSWORD);
});

it('sends no mail when the current password is wrong', async () => {
  const { accessToken } = await signIn(api);
  api.mails.length = 0;
  await change(accessToken, 'wrong-horse-9');
  expect(api.mails).toEqual([]);
});

it('ends a sign-in with the old password that was under way', async () => {
  const { username, password, accessToken } = await signIn(api);
  const [changed, ...logins] = await Promise.all([
    change(accessToken, password),
    ...Array.from({ length: 12 }, () => login(username, password)),
  ]);
  expect(changed.status).toBe(200);
  const opened = logins.filter(({ status }) => status === 200);
  const alive = await Promise.all(opened.map(({ body }) => me((body as Tokens).accessToken)));
  expect(alive.filter((status) => status !== 401)).toEqual([]);
});
