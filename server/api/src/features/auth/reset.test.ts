import { afterEach, beforeEach, expect, it } from 'vitest';

import { lastCode, register, signIn, startApi, type TestApi } from '../../../test/api.ts';

// One API for each test: it allows 30 requests with codes in 15 minutes.
let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

const NEW_PASSWORD = 'new-horse-22';

const post = (path: string, body: object) => api.request.post(`/api/v1/auth/${path}`).send(body);

const login = async (username: string, password: string) =>
  (await post('login', { username, password })).status;

const me = async (token: string) =>
  (await api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status;

const check = async (target: string, code: string) =>
  (await post('otp/verify', { target, code, purpose: 'reset-password' })).body as unknown;

const reset = async (email: string, code: string, password = NEW_PASSWORD) =>
  (await post('reset-password', { email, code, password })).body as unknown;

const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

async function askForCode(email: string): Promise<string> {
  await post('forgot-password', { email });
  return lastCode(api, email);
}

it('sets a new password with the code from the mail, after the code screen checked it', async () => {
  const { email, username, password } = await register(api);
  const code = await askForCode(email);
  expect(await check(email, code)).toEqual({ success: true });
  expect(await reset(email.toUpperCase(), code)).toEqual({ success: true });
  expect(await login(username, password)).toBe(401);
  expect(await login(username, NEW_PASSWORD)).toBe(200);
});

it('signs the person out everywhere', async () => {
  const { email, accessToken, refreshToken } = await signIn(api);
  await reset(email, await askForCode(email));
  expect(await me(accessToken)).toBe(401);
  expect((await post('refresh', { refreshToken })).status).toBe(401);
});

it('takes a code once', async () => {
  const { email, username } = await register(api);
  const code = await askForCode(email);
  await reset(email, code);
  expect(await check(email, code)).toEqual({ success: false });
  expect(await reset(email, code, 'other-horse-33')).toEqual({ success: false });
  expect(await login(username, NEW_PASSWORD)).toBe(200);
});

it('takes a code once when two resets arrive together', async () => {
  const { email, username } = await register(api);
  const code = await askForCode(email);
  const passwords = ['first-horse-11', 'second-horse-22'];
  const replies = await Promise.all(passwords.map((password) => reset(email, code, password)));
  const won = replies.map((reply) => (reply as { success: boolean }).success);
  expect(won.filter(Boolean)).toHaveLength(1);
  const statuses = await Promise.all(passwords.map((password) => login(username, password)));
  expect(statuses).toEqual(won.map((isWinner) => (isWinner ? 200 : 401)));
});

it('counts wrong codes of the check and of the reset together, and right ones not at all', async () => {
  const { email } = await register(api);
  const code = await askForCode(email);
  for (let count = 0; count < 2; count += 1) {
    expect(await check(email, wrong(code))).toEqual({ success: false });
    expect(await reset(email, wrong(code))).toEqual({ success: false });
    expect(await check(email, code)).toEqual({ success: true });
  }
  expect(await reset(email, code)).toEqual({ success: true });

  api.wait(60);
  const next = await askForCode(email);
  for (let count = 0; count < 5; count += 1) {
    await reset(email, wrong(next));
  }
  expect(await reset(email, next)).toEqual({ success: false });
});

it('refuses a code that is too old, or that was sent to confirm the address', async () => {
  const { email, username, password } = await register(api);
  expect(await reset(email, lastCode(api, email))).toEqual({ success: false });
  const code = await askForCode(email);
  api.wait(601);
  expect(await reset(email, code)).toEqual({ success: false });
  expect(await login(username, password)).toBe(200);
});

it('answers the same for an address without an account', async () => {
  const email = 'nobody@example.com';
  await post('forgot-password', { email });
  expect(await reset(email, '123456')).toEqual({ success: false });
});

it('asks for a password that is as strong as at registration', async () => {
  const { email } = await register(api);
  const code = await askForCode(email);
  const reply = await post('reset-password', { email, code, password: 'short' });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path: 'password' }, { path: 'password' }] });
  expect(await reset(email, code)).toEqual({ success: true });
});

it('tells the person by mail that the password is new, and only then', async () => {
  const { email } = await register(api);
  const code = await askForCode(email);
  api.mails.length = 0;
  await reset(email, wrong(code));
  expect(api.mails).toEqual([]);
  await reset(email, code);
  expect(api.mails.map(({ to, subject }) => [to, subject])).toEqual([
    [email, 'Your password was changed'],
  ]);
});

it('keeps the code and the password out of the log', async () => {
  const { email } = await register(api);
  const code = await askForCode(email);
  api.log.length = 0;
  await reset(email, code);
  const log = api.log.join('');
  expect(log).toContain('/api/v1/auth/reset-password');
  for (const secret of [email, code, NEW_PASSWORD]) {
    expect(log).not.toContain(secret);
  }
});
