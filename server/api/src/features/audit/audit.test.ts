import express, { Router, type ErrorRequestHandler } from 'express';
import supertest from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, type TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';
import { disableUser } from '../../contract/admin/users.ts';
import { createAdminMount } from '../../shared/admin-mount.ts';

let api: TestApi;
let owner: Awaited<ReturnType<typeof enter>>;

beforeAll(async () => {
  api = await startPortal();
  owner = await enter(api, 'owner');
});

afterAll(() => api.stop());

type Entry = { action: string; target: string; admin: string; changes: Record<string, unknown> };
async function audit(page = 1) {
  const reply = await call(api, 'get', '/audit', owner.cookie).query({ page });
  return reply.body as { items: Entry[]; total: number };
}

it('AC-B-6: records who changed what, with the old and the new value', async () => {
  const user = await register(api, { username: 'private-name', email: 'private@example.com' });
  await call(api, 'patch', `/users/${user.id}`, owner.cookie).send({ disabled: true });
  await call(api, 'put', '/flags', owner.cookie).send({ flags: { newHome: true, old: true } });
  await call(api, 'put', '/flags', owner.cookie).send({ flags: { newHome: false, old: true } });
  const { items } = await audit();
  expect(items.slice(0, 3)).toMatchObject([
    { action: 'flags.update', changes: { newHome: { from: true, to: false } } },
    { action: 'flags.update', changes: { newHome: { from: null, to: true } } },
    {
      admin: 'The owner',
      action: 'user.disable',
      target: `user:${user.id}`,
      changes: { disabled: { from: false, to: true } },
    },
  ]);
  expect(Object.keys(items[0]?.changes ?? {})).toEqual(['newHome']);
  // A viewer reads this log but may not look at users.
  expect(JSON.stringify(items)).not.toMatch(/private/);
});

it('stays readable when a flag has the name of something every object has', async () => {
  for (const flags of [{ constructor: true, toString: false }, {}]) {
    await call(api, 'put', '/flags', owner.cookie).send({ flags });
  }
  const { items } = await audit();
  expect(items.slice(0, 2).map(({ changes }) => Object.entries(changes))).toEqual([
    expect.arrayContaining([
      ['constructor', { from: true, to: null }],
      ['toString', { from: false, to: null }],
    ]),
    expect.arrayContaining([
      ['constructor', { from: null, to: true }],
      ['toString', { from: null, to: false }],
    ]),
  ]);
});

it('records no attempt that failed', async () => {
  const { total } = await audit();
  await call(api, 'patch', '/users/999999', owner.cookie).send({ disabled: true });
  await call(api, 'put', '/flags', owner.cookie).send({ flags: { 'not a flag': true } });
  expect((await audit()).total).toBe(total);
});

it('undoes the change when its entry cannot be saved', async () => {
  const user = await register(api);
  const router = Router();
  const mount = createAdminMount(router, {
    db: api.db,
    clock: api.now,
    authenticate: () =>
      Promise.resolve({ id: owner.id, name: '', email: '', role: 'owner', sessionId: 1 }),
  });
  mount.write(disableUser, async ({ params: { id } }, tables) => {
    const [row] = await tables.User.where({ id }).updateAll({ disabledAt: api.now() });
    expect(row?.disabledAt).not.toBeNull();
    // PostgreSQL cannot store this character.
    return { reply: {} as never, audit: { action: 'user.disable', target: '\u0000' } };
  });
  const app = express().use(express.json(), router);
  // Express knows an error handler by its four parameters.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- see above
  const silent: ErrorRequestHandler = (_error, _request, response, _next) => {
    response.sendStatus(500);
  };
  app.use(silent);
  const reply = await supertest(app).patch(`/admin/users/${user.id}`).send({ disabled: true });
  expect(reply.status).toBe(500);
  expect((await api.db.orm.public.User.first({ id: user.id }))?.disabledAt).toBeNull();
});

it('refuses to connect a change without an entry', () => {
  const mount = createAdminMount(Router(), {
    db: api.db,
    clock: api.now,
    authenticate: () => Promise.reject(new Error('not used')),
  });
  expect(() => {
    mount.read(disableUser, () => Promise.reject(new Error('not used')));
  }).toThrow('needs `write`');
});

it('shows 20 entries per page, newest first', async () => {
  for (let index = 0; index < 21; index += 1) {
    await call(api, 'put', '/flags', owner.cookie).send({ flags: { [`flag${index}`]: true } });
  }
  const [first, second] = [await audit(), await audit(2)];
  expect(first.items).toHaveLength(20);
  expect(first.items[0]?.changes).toHaveProperty('flag20');
  expect(second.items[0]?.changes).toHaveProperty('flag0');
});

it('counts for the overview', async () => {
  const [yesterday, tomorrow] = [-1, 1].map(
    (days) => new Date(api.now().getTime() + days * 24 * 3600 * 1000),
  );
  const entry = { type: 'announcement', values: {}, publishedAt: yesterday };
  await api.db.orm.public.ContentEntry.createAll([
    { ...entry, slug: 'live' },
    { ...entry, slug: 'scheduled', publishAt: tomorrow },
    { ...entry, slug: 'ended', expireAt: yesterday },
    { ...entry, slug: 'draft', publishedAt: null },
  ]);
  const reply = await call(api, 'get', '/overview', owner.cookie);
  expect(reply.body).toMatchObject({
    disabledUsers: 1,
    publishedEntries: 1,
    maintenance: false,
    changedFlags: 1,
  });
  expect((reply.body as { users: number }).users).toBeGreaterThan(1);
});
