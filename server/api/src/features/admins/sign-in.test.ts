import supertest from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';
import {
  addAdmin,
  call,
  codeFor,
  cookieOf,
  enter,
  portalEnv,
  signInAs,
  startPortal,
} from '../../../test/portal.ts';
import { createApp } from '../../app.ts';
import { loadEnv } from '../../shared/env.ts';
import { createLogger } from '../../shared/logger.ts';

let api: TestApi;

beforeAll(async () => {
  api = await startPortal();
});

afterAll(() => api.stop());

const FAILED = { title: 'The email, password or code is wrong', status: 401 };

it('AC-B-6: signs in with password and code, and knows the role', async () => {
  const person = await addAdmin(api, 'support');
  const reply = await signInAs(api, person);
  expect(reply.status).toBe(200);
  const session = {
    id: person.id,
    name: 'The support',
    email: person.email,
    role: 'support',
    permissions: [
      'users:read',
      'users:revoke-sessions',
      'notifications:read',
      'support:read',
      'support:write',
    ],
  };
  expect(reply.body).toEqual(session);
  api.wait(30);
  const again = await call(api, 'get', '/session', await cookieOf(api, person));
  expect(again.body).toEqual(session);
  expect(again.get('Cache-Control')).toBe('no-store');
});

it('AC-B-6: gives every failure the same answer', async () => {
  const person = await addAdmin(api, 'viewer');
  const disabled = await addAdmin(api, 'viewer');
  await api.db.orm.public.Admin.where({ id: disabled.id }).updateAll({ disabledAt: api.now() });
  const code = codeFor(api, person.key);
  const wrongCode = code === '000000' ? '000001' : '000000';
  for (const [given, change] of [
    [person, { password: 'not the password' }],
    [person, { code: wrongCode }],
    [person, { email: 'nobody@team.example.com' }],
    [disabled, { code: codeFor(api, disabled.key) }],
  ] as const) {
    const body = { email: given.email, password: given.password, code, ...change };
    const reply = await call(api, 'post', '/session').send(body);
    expect(reply.body).toMatchObject(FAILED);
    expect(reply.get('Set-Cookie')).toBeUndefined();
  }
});

it('AC-B-6: accepts a code only once', async () => {
  const person = await addAdmin(api, 'viewer');
  expect((await signInAs(api, person)).status).toBe(200);
  expect((await signInAs(api, person)).status).toBe(401);
  api.wait(30);
  expect((await signInAs(api, person)).status).toBe(200);
});

it('AC-B-6: accepts a code once when eight requests bring it together', async () => {
  const person = await addAdmin(api, 'viewer');
  const replies = await Promise.all(Array.from({ length: 8 }, () => signInAs(api, person)));
  expect(replies.filter(({ status }) => status === 200)).toHaveLength(1);
});

it('AC-B-6: locks for 15 minutes after five wrong passwords or codes', async () => {
  const person = await addAdmin(api, 'viewer');
  for (const change of [
    { password: 'wrong' },
    { code: '000000' },
    { password: 'wrong' },
    { code: '000000' },
    { password: 'wrong' },
  ]) {
    await call(api, 'post', '/session').send({
      email: person.email,
      password: person.password,
      code: codeFor(api, person.key),
      ...change,
    });
  }
  expect((await signInAs(api, person)).body).toMatchObject(FAILED);

  // The lock is in the database, so a restart does not lift it.
  const restarted = restart();
  expect((await signInAs(restarted, person)).status).toBe(401);

  api.wait(14 * 60);
  expect((await signInAs(api, person)).status).toBe(401);
  api.wait(61);
  expect((await signInAs(api, person)).status).toBe(200);
  const entries = await api.db.orm.public.AuditEntry.where({ target: `admin:${person.id}` })
    .orderBy((row) => row.id.asc())
    .all();
  expect(entries.map(({ action }) => action)).toEqual(['admin.lock', 'admin.sign-in']);
});

/** A second process on the same database. */
function restart(): TestApi {
  const env = loadEnv({
    ...portalEnv,
    DATABASE_URL: 'postgres://unused/unused',
    AUTH_SECRET: 's'.repeat(32),
    LOG_LEVEL: 'silent',
  });
  const app = createApp({
    env,
    db: api.db,
    clock: api.now,
    logger: createLogger(env),
    mailer: { send: () => Promise.resolve() },
    media: api.media,
  });
  return { ...api, app, request: supertest(app) };
}

it('AC-B-6: counts each of eight wrong tries that arrive together', async () => {
  const person = await addAdmin(api, 'viewer');
  await Promise.all(
    Array.from({ length: 8 }, () =>
      call(api, 'post', '/session').send({
        email: person.email,
        password: 'wrong',
        code: '000000',
      }),
    ),
  );
  expect((await signInAs(api, person)).status).toBe(401);
});

it('ends the session after eight hours, and at once on sign-out', async () => {
  const person = await enter(api, 'viewer');
  api.wait(8 * 3600 - 1);
  expect((await call(api, 'get', '/session', person.cookie)).status).toBe(200);
  api.wait(1);
  expect((await call(api, 'get', '/session', person.cookie)).status).toBe(401);

  const cookie = await cookieOf(api, person);
  const reply = await call(api, 'delete', '/session', cookie);
  expect(reply.status).toBe(200);
  expect(reply.get('Set-Cookie')?.[0]).toMatch(/^portal_session=; .*Expires=Thu, 01 Jan 1970/);
  expect((await call(api, 'get', '/session', cookie)).status).toBe(401);
});

it('keeps the app and the portal apart', async () => {
  const user = await signIn(api);
  const admin = await enter(api, 'owner');
  const withToken = await call(api, 'get', '/users').set(
    'Authorization',
    `Bearer ${user.accessToken}`,
  );
  expect(withToken.status).toBe(401);
  const withCookie = await api.request.get('/api/v1/auth/me').set('Cookie', admin.cookie);
  expect(withCookie.status).toBe(401);
});

it.each([
  ['another site', { Origin: 'https://evil.example.com' }],
  ['a site whose name only starts the same', { Origin: 'https://portal.example.com.evil.com' }],
  ['no site', {}],
])('refuses a change from %s, also with the cookie', async (_case, headers) => {
  const { cookie } = await enter(api, 'owner');
  for (const [method, path] of [
    ['post', '/session'],
    ['delete', '/session'],
    ['put', '/flags'],
    ['post', '/nothing-here'],
  ] as const) {
    const reply = await api.request[method](`/api/v1/admin${path}`)
      .set({ ...headers, Cookie: cookie })
      .send({ flags: {} });
    expect(reply.body).toMatchObject({ status: 403, title: 'Only the portal may call this' });
  }
});

it.each(['staging', 'prod'])('sets a cookie in %s that no script can read', async (APP_ENV) => {
  const other = await startPortal({
    APP_ENV,
    MAIL_URL: 'smtp://localhost',
    MEDIA_URL: 'file:.media',
  });
  const reply = await signInAs(other, await addAdmin(other, 'owner'));
  const [name, ...attributes] = (reply.get('Set-Cookie')?.[0] ?? '').split('; ');
  expect(name).toMatch(/^__Host-portal_session=[\w-]{43}$/);
  expect(attributes.filter((text) => !text.startsWith('Expires=')).sort()).toEqual([
    'HttpOnly',
    'Max-Age=28800',
    'Path=/',
    'SameSite=Strict',
    'Secure',
  ]);
  await other.stop();
});

it('has no portal without its settings', async () => {
  const plain = await startApi();
  for (const path of ['/session', '/users', '/nothing-here']) {
    expect((await call(plain, 'get', path)).status).toBe(404);
  }
  expect((await call(plain, 'post', '/session').send({})).status).toBe(404);
  await plain.stop();
});

it('AC-B-8: writes no address, password, code or cookie to the log', async () => {
  const person = await enter(api, 'owner');
  await call(api, 'post', '/session').send({ email: person.email, password: 'wrong', code: '1' });
  const log = api.log.join('\n');
  expect(log).toContain('/api/v1/admin/session');
  for (const secret of [person.email, person.password, person.key, person.cookie.split('=')[1]]) {
    expect(log).not.toContain(secret);
  }
});
