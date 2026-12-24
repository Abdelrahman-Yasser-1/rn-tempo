import { afterAll, beforeAll, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

const post = (path: string, body: object) => api.request.post(`/api/v1/auth/${path}`).send(body);

const me = async (token: string) =>
  (await api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status;

const refresh = async (refreshToken: string) => (await post('refresh', { refreshToken })).status;

it('ends the session on the server, not only on the phone', async () => {
  const { accessToken, refreshToken } = await signIn(api);
  const reply = await post('logout', { refreshToken });
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ success: true });
  expect(await me(accessToken)).toBe(401);
  expect(await refresh(refreshToken)).toBe(401);
});

it('works after the access token has expired', async () => {
  const { accessToken, refreshToken } = await signIn(api);
  api.wait(16 * 60);
  expect(await me(accessToken)).toBe(401);
  await post('logout', { refreshToken });
  expect(await refresh(refreshToken)).toBe(401);
});

it('ends the session also with a refresh token that was already used', async () => {
  const { refreshToken } = await signIn(api);
  const next = (await post('refresh', { refreshToken })).body as { refreshToken: string };
  await post('logout', { refreshToken });
  expect(await refresh(next.refreshToken)).toBe(401);
});

it('leaves the other phone of the same person signed in', async () => {
  const { username, password, refreshToken } = await signIn(api);
  const other = (await post('login', { username, password })).body as { accessToken: string };
  await post('logout', { refreshToken });
  expect(await me(other.accessToken)).toBe(200);
});

it('answers the same for a token it does not know', async () => {
  const reply = await post('logout', { refreshToken: 'never-given-out' });
  expect(reply.status).toBe(200);
  expect(reply.body).toEqual({ success: true });
});
