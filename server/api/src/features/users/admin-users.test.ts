import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, signIn, type TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';

let api: TestApi;
let admin: string;

beforeAll(async () => {
  api = await startPortal();
  admin = (await enter(api, 'admin')).cookie;
});

afterAll(() => api.stop());

type List = { items: { id: number; username: string }[]; total: number; pageSize: number };
const search = async (text: string, page = 1) =>
  (await call(api, 'get', '/users', admin).query({ search: text, page })).body as List;

it('finds users by any name or by email, in any case', async () => {
  const { id } = await register(api, {
    username: 'salma_k',
    firstName: 'Salma',
    lastName: 'Kamal',
    email: 'salma@post.example.com',
  });
  for (const text of ['SALMA', 'kamal', 'ma_k', '@post.']) {
    expect((await search(text)).items.map((user) => user.id)).toEqual([id]);
  }
});

it('takes the signs of LIKE as plain text', async () => {
  await register(api, { username: 'plain' });
  expect((await search('pl_in')).total).toBe(0);
  expect((await search('%')).total).toBe(0);
  expect((await search('\\')).total).toBe(0);
});

it('shows 20 users per page, newest first', async () => {
  await api.db.orm.public.User.createAll(
    Array.from({ length: 21 }, (_, index) => ({
      username: `page${index}`,
      email: `page${index}@example.com`,
      firstName: 'Nour',
      lastName: 'Pageable',
      passwordHash: '',
    })),
  );
  const first = await search('pageable');
  const second = await search('pageable', 2);
  expect(first).toMatchObject({ total: 21, pageSize: 20 });
  expect([first.items.length, second.items.length]).toEqual([20, 1]);
  const ids = [...first.items, ...second.items].map(({ id }) => id);
  expect(ids).toEqual([...ids].sort((one, other) => other - one));
});

it('shows one user without the password, and counts the devices', async () => {
  const user = await signIn(api);
  await api.request.post('/api/v1/auth/login').send(user);
  const reply = await call(api, 'get', `/users/${user.id}`, admin);
  expect(reply.body).toMatchObject({ id: user.id, activeSessions: 2, disabled: false });
  expect(JSON.stringify(reply.body)).not.toMatch(/password|argon/i);
  expect((await call(api, 'get', '/users/999999', admin)).status).toBe(404);
});

const me = (accessToken: string) =>
  api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
const refresh = (refreshToken: string) =>
  api.request.post('/api/v1/auth/refresh').send({ refreshToken });

it('signs a user out on every device at once', async () => {
  const user = await signIn(api);
  const reply = await call(api, 'delete', `/users/${user.id}/sessions`, admin);
  expect(reply.body).toEqual({ revoked: 1 });
  expect((await me(user.accessToken)).status).toBe(401);
  expect((await refresh(user.refreshToken)).status).not.toBe(200);
  expect((await api.request.post('/api/v1/auth/login').send(user)).status).toBe(200);
});

it('keeps a disabled user out until they are allowed again', async () => {
  const user = await signIn(api);
  const disable = (disabled: boolean) =>
    call(api, 'patch', `/users/${user.id}`, admin).send({ disabled });
  expect((await disable(true)).body).toMatchObject({ disabled: true });
  expect((await me(user.accessToken)).status).toBe(401);
  expect((await api.request.post('/api/v1/auth/login').send(user)).status).not.toBe(200);
  expect((await disable(false)).body).toMatchObject({ disabled: false });
  expect((await me(user.accessToken)).status).toBe(401);
  expect((await api.request.post('/api/v1/auth/login').send(user)).status).toBe(200);
});
