import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, signIn, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

const add = (body: object) => api.request.post('/api/v1/users/add').send(body);

const account = {
  firstName: 'Nour',
  lastName: 'Adel',
  username: 'someone-new',
  email: 'someone-new@example.com',
  password: 'correct-horse-1',
};

it.each([
  ['username', { email: 'free@example.com' }],
  ['email', { username: 'free-name' }],
])('answers 422 and names a taken %s', async (field, free) => {
  const taken = await register(api);
  const reply = await add({ ...account, [field]: taken[field as 'email'].toUpperCase(), ...free });
  expect(reply.status).toBe(422);
  expect(reply.body).toMatchObject({ errors: [{ path: field }] });
});

it.each([
  ['a short password', { password: 'short1' }, 'password'],
  ['a password without a number', { password: 'correct-horse' }, 'password'],
  ['a wrong address', { email: 'nour' }, 'email'],
  ['a short name', { firstName: 'N' }, 'firstName'],
])('refuses %s', async (_case, change, path) => {
  const reply = await add({ ...account, ...change });
  expect(reply.status).toBe(400);
  expect(reply.body).toMatchObject({ errors: [{ path }] });
});

it('never returns the password or its hash', async () => {
  const reply = await add(account);
  expect(reply.status).toBe(201);
  expect(Object.keys(reply.body as object).sort()).toEqual(
    ['email', 'firstName', 'gender', 'id', 'image', 'lastName', 'username'].sort(),
  );
});

it('updates the own profile, and only that', async () => {
  const user = await signIn(api);
  const other = await register(api);
  const put = (id: number, body: object) =>
    api.request
      .put(`/api/v1/users/${id}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send(body);

  const change = { firstName: 'Laila', lastName: 'Adel', email: 'Laila@Example.com' };
  const reply = await put(user.id, { ...change, id: 1, username: 'admin' });
  expect(reply.status).toBe(200);
  expect(reply.body).toMatchObject({
    id: user.id,
    username: user.username,
    firstName: 'Laila',
    email: 'laila@example.com',
  });
  expect((await put(other.id, change)).status).toBe(403);
  expect((await put(user.id, { email: other.email })).status).toBe(422);
  expect((await api.request.put(`/api/v1/users/${user.id}`).send(change)).status).toBe(401);
});

it('asks to confirm a changed address again', async () => {
  const user = await signIn(api);
  const row = api.db.orm.public.User.where({ id: user.id });
  await row.updateFirst({ emailVerifiedAt: new Date() });
  const put = (body: object) =>
    api.request
      .put(`/api/v1/users/${user.id}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send(body);
  await put({ email: user.email, firstName: 'Same' });
  expect((await row.first())?.emailVerifiedAt).toBeInstanceOf(Date);
  await put({ email: 'moved@example.com' });
  expect((await row.first())?.emailVerifiedAt).toBeNull();
});

it('gives a username to one of eight people who ask at once', async () => {
  const person = {
    firstName: 'Nour',
    lastName: 'Adel',
    username: 'wanted',
    email: 'wanted@example.com',
    password: 'correct-horse-1',
  };
  const own = await startApi();
  const replies = await Promise.all(
    Array.from({ length: 8 }, () => own.request.post('/api/v1/users/add').send(person)),
  );
  await own.stop();
  const statuses = replies.map(({ status }) => status).sort((a, b) => a - b);
  expect(statuses).toEqual([201, 422, 422, 422, 422, 422, 422, 422]);
});
