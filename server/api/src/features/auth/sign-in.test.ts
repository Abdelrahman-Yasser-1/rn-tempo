import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

const login = (body: object) => api.request.post('/api/v1/auth/login').send(body);
const me = (token: string) =>
  api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

it('AC-B-2: a new user registers, signs in and reads a complete profile', async () => {
  const { username, password, email, id } = await register(api);
  const reply = await login({ username, password, expiresInMins: 60 });
  expect(reply.status).toBe(200);
  const user = {
    id,
    username,
    email,
    firstName: 'Nour',
    lastName: 'Adel',
    gender: '',
    image: '',
  };
  expect(reply.body).toEqual({
    ...user,
    accessToken: expect.any(String) as string,
    refreshToken: expect.any(String) as string,
  });
  const profile = await me((reply.body as { accessToken: string }).accessToken);
  expect(profile.status).toBe(200);
  expect(profile.body).toEqual(user);
});

it('ignores case and outer spaces in a username', async () => {
  const { username, password } = await register(api, { username: 'Mona.Said' });
  expect((await login({ username: '  mona.SAID ', password })).status).toBe(200);
  expect(username).toBe('Mona.Said');
});

it('gives a wrong password and an unknown user the same answer', async () => {
  const { username } = await register(api);
  const wrong = await login({ username, password: 'wrong-password-1' });
  const unknown = await login({ username: 'nobody', password: 'wrong-password-1' });
  expect(wrong.status).toBe(401);
  expect(unknown.status).toBe(401);
  expect(unknown.body).toEqual(wrong.body);
});

it('names the missing field with 400', async () => {
  const reply = await login({ username: 'nour' });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path: 'password' }] });
});

it('lets the app shorten an access token, never lengthen it', async () => {
  const { username, password } = await register(api);
  const tokens = await Promise.all(
    [1, 60].map(async (expiresInMins) => {
      const reply = await login({ username, password, expiresInMins });
      return (reply.body as { accessToken: string }).accessToken;
    }),
  );
  const [short = '', long = ''] = tokens;
  api.wait(61);
  expect((await me(short)).status).toBe(401);
  expect((await me(long)).status).toBe(200);
  api.wait(15 * 60);
  expect((await me(long)).status).toBe(401);
});

it.each([
  ['no token', undefined],
  ['a broken token', 'Bearer nonsense'],
  ['another scheme', 'Basic bm91cjpub3Vy'],
])('answers 401 to %s', async (_case, header) => {
  const request = api.request.get('/api/v1/auth/me');
  const reply = await (header === undefined ? request : request.set('Authorization', header));
  expect(reply.status).toBe(401);
  expect(reply.get('WWW-Authenticate')).toBe('Bearer');
});

it('stops a disabled user at once', async () => {
  const { id, username, password, accessToken, refreshToken } = await signIn(api);
  await api.db.orm.public.User.where({ id }).updateFirst({ disabledAt: new Date() });
  expect((await me(accessToken)).status).toBe(401);
  expect((await login({ username, password })).status).toBe(401);
  const refresh = await api.request.post('/api/v1/auth/refresh').send({ refreshToken });
  expect(refresh.status).toBe(401);
});

it('stops guessing after ten wrong passwords', async () => {
  const own = await startApi();
  const { username, password } = await register(own);
  const attempt = (guess: string) =>
    own.request.post('/api/v1/auth/login').send({ username, password: guess });
  expect((await attempt(password)).status).toBe(200);
  for (let count = 0; count < 10; count += 1) {
    expect((await attempt('wrong-password-1')).status).toBe(401);
  }
  const reply = await attempt('wrong-password-1');
  expect(reply.status).toBe(429);
  expect(reply.type).toBe('application/problem+json');
  expect(Number(reply.get('Retry-After'))).toBeGreaterThan(0);
  await own.stop();
});
