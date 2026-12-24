import { afterAll, beforeAll, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

type Tokens = { accessToken: string; refreshToken: string };

async function refresh(refreshToken: string) {
  const reply = await api.request.post('/api/v1/auth/refresh').send({ refreshToken });
  return { status: reply.status, ...(reply.body as Tokens) };
}

const me = async (token: string) =>
  (await api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)).status;

it('trades a refresh token for new tokens', async () => {
  const first = await signIn(api);
  const second = await refresh(first.refreshToken);
  expect(second.status).toBe(200);
  expect(second.refreshToken).not.toBe(first.refreshToken);
  expect(await me(second.accessToken)).toBe(200);
  expect((await refresh(second.refreshToken)).status).toBe(200);
});

it('forgives a repeated token for 30 seconds, because a phone can lose the reply', async () => {
  const first = await signIn(api);
  await refresh(first.refreshToken);
  api.wait(29);
  const again = await refresh(first.refreshToken);
  expect(again.status).toBe(200);
  api.wait(60);
  expect((await refresh(again.refreshToken)).status).toBe(200);
});

it('ends the session when a used token comes back later', async () => {
  const first = await signIn(api);
  const second = await refresh(first.refreshToken);
  api.wait(31);
  expect((await refresh(first.refreshToken)).status).toBe(401);
  // Still revoked afterwards: the 401 must not undo it.
  expect(await me(second.accessToken)).toBe(401);
  expect((await refresh(second.refreshToken)).status).toBe(401);
});

it('notices two holders of one session even when both refreshed within the 30 seconds', async () => {
  const first = await signIn(api);
  const thief = await refresh(first.refreshToken);
  const owner = await refresh(first.refreshToken);
  api.wait(31);
  expect((await refresh(owner.refreshToken)).status).toBe(200);
  expect((await refresh(thief.refreshToken)).status).toBe(401);
  expect(await me(owner.accessToken)).toBe(401);
});

it('survives eight refreshes at once with one token', async () => {
  const first = await signIn(api);
  const replies = await Promise.all(Array.from({ length: 8 }, () => refresh(first.refreshToken)));
  expect(replies.map(({ status }) => status)).toEqual(Array.from({ length: 8 }, () => 200));
  api.wait(31);
  const later = await Promise.all(replies.map(({ accessToken }) => me(accessToken)));
  expect(new Set(later)).toEqual(new Set([200]));
  const { RefreshToken } = api.db.orm.public;
  const unused = await RefreshToken.where((token) => token.usedAt.isNull())
    .where((token) => token.session.some((session) => session.userId.eq(first.id)))
    .all();
  expect(unused).toHaveLength(1);
});

it('refuses an unknown and an expired token', async () => {
  const { refreshToken } = await signIn(api);
  expect((await refresh('unknown')).status).toBe(401);
  api.wait(30 * 24 * 3600 + 1);
  expect((await refresh(refreshToken)).status).toBe(401);
});

it('stores only hashes of tokens', async () => {
  const { refreshToken } = await signIn(api);
  const rows = await api.db.orm.public.RefreshToken.all();
  expect(JSON.stringify(rows)).not.toContain(refreshToken);
});
