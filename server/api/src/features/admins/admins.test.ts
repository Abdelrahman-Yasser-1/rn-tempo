import { afterAll, beforeAll, expect, it } from 'vitest';

import type { TestApi } from '../../../test/api.ts';
import { addAdmin, call, codeFor, enter, PORTAL, startPortal } from '../../../test/portal.ts';

let api: TestApi;
let owner: string;

beforeAll(async () => {
  api = await startPortal();
  owner = (await enter(api, 'owner')).cookie;
});

afterAll(() => api.stop());

let count = 0;

/** Invites somebody and opens the mail. */
async function invite(role = 'editor', email = `new${(count += 1)}@team.example.com`) {
  const reply = await call(api, 'post', '/invites', owner).send({ email, role });
  expect(reply.status).toBe(201);
  const mail = api.mails.at(-1);
  expect(mail?.to).toBe(email);
  const token = new RegExp(`${PORTAL}/invite#([\\w-]+)`).exec(mail?.text ?? '')?.[1] ?? '';
  return { id: (reply.body as { id: number }).id, email, token, reply };
}

const open = (token: string) => call(api, 'post', '/invites/open').send({ token });

async function accept(token: string, change: object = {}) {
  const { key } = (await open(token)).body as { key: string };
  const body = { token, name: 'Mona', password: 'a long new password', code: codeFor(api, key) };
  return {
    key,
    reply: await call(api, 'post', '/invites/accept').send({ ...body, ...change }),
  };
}

it('AC-B-6: an invited person sets a password and a second factor, then signs in', async () => {
  const { email, token, reply } = await invite();
  expect(JSON.stringify(reply.body)).not.toContain(token);
  const opened = await open(token);
  expect(opened.body).toMatchObject({ email, role: 'editor' });
  expect((opened.body as { uri: string }).uri).toMatch(/^otpauth:\/\/totp\/portal\.example\.com:/);

  const { key, reply: accepted } = await accept(token);
  expect(accepted.status).toBe(201);
  const signIn = () =>
    call(api, 'post', '/session').send({
      email,
      password: 'a long new password',
      code: codeFor(api, key),
    });
  // The code that proved the second factor is used up.
  expect((await signIn()).status).toBe(401);
  api.wait(30);
  expect((await signIn()).body).toMatchObject({ name: 'Mona', role: 'editor' });
});

it('an invite works once, also when it is accepted twice at the same time', async () => {
  const { token, email } = await invite();
  const replies = await Promise.all([accept(token), accept(token), accept(token)]);
  expect(replies.map(({ reply }) => reply.status).sort()).toEqual([201, 404, 404]);
  expect((await open(token)).status).toBe(404);
  const { admins } = await api.db.orm.public.Admin.where({ email }).aggregate((all) => ({
    admins: all.count(),
  }));
  expect(admins).toBe(1);
});

it('an invite ends after three days, when it is withdrawn, and when a new one is sent', async () => {
  const old = await invite();
  const newer = await invite('viewer', old.email);
  expect((await open(old.token)).status).toBe(404);
  expect((await open(newer.token)).body).toMatchObject({ role: 'viewer' });
  expect((await call(api, 'delete', `/invites/${newer.id}`, owner)).status).toBe(200);
  expect((await open(newer.token)).status).toBe(404);
  expect((await call(api, 'delete', `/invites/${newer.id}`, owner)).status).toBe(404);

  const late = await invite();
  api.wait(3 * 24 * 3600);
  expect((await open(late.token)).status).toBe(404);
  owner = (await enter(api, 'owner')).cookie;
});

it('a wrong code or a short password creates nothing and leaves the invite open', async () => {
  const { token, email } = await invite();
  expect((await accept(token, { code: '000000' })).reply.body).toMatchObject({
    status: 422,
    errors: [{ path: 'code' }],
  });
  expect((await accept(token, { password: 'short' })).reply.status).toBe(400);
  expect(await api.db.orm.public.Admin.first({ email })).toBeNull();
  expect((await accept(token)).reply.status).toBe(201);
});

it('a new invite replaces a lost phone and ends the old sessions', async () => {
  const person = await enter(api, 'support');
  const { token } = await invite('support', person.email);
  expect((await call(api, 'get', '/session', person.cookie)).status).toBe(200);
  const { reply, key } = await accept(token);
  expect(reply.status).toBe(201);
  expect(key).not.toBe(person.key);
  expect((await call(api, 'get', '/session', person.cookie)).status).toBe(401);
});

it('AC-B-7: no request makes an owner or changes one', async () => {
  const other = await addAdmin(api, 'owner');
  const viewer = await addAdmin(api, 'viewer');
  const email = 'ambitious@team.example.com';
  const send = (method: 'post' | 'patch', path: string, body: object) =>
    call(api, method, path, owner)
      .send(body)
      .then(({ status }) => status);
  expect(await send('post', '/invites', { email, role: 'owner' })).toBe(400);
  expect(await send('patch', `/admins/${viewer.id}`, { role: 'owner' })).toBe(400);
  expect(await send('patch', `/admins/${other.id}`, { role: 'viewer' })).toBe(409);
  expect(await send('patch', `/admins/${other.id}`, { disabled: true })).toBe(409);
  expect(await send('post', '/invites', { email: other.email, role: 'viewer' })).toBe(409);
});

it('an old invite does not take an account over that became an owner', async () => {
  const { token, email } = await invite();
  const { key } = (await open(token)).body as { key: string };
  const other = await addAdmin(api, 'owner');
  await api.db.orm.public.Admin.where({ id: other.id }).updateAll({ email });
  const reply = await call(api, 'post', '/invites/accept').send({
    token,
    name: 'Mona',
    password: 'a long new password',
    code: codeFor(api, key),
  });
  expect(reply.status).toBe(404);
});

it('a new role counts for the next request, and disabling ends the session', async () => {
  const person = await enter(api, 'viewer');
  const change = (body: object) => call(api, 'patch', `/admins/${person.id}`, owner).send(body);
  expect((await call(api, 'get', '/users', person.cookie)).status).toBe(403);
  expect((await change({ role: 'support' })).body).toMatchObject({ role: 'support' });
  expect((await call(api, 'get', '/users', person.cookie)).status).toBe(200);

  const { token } = await invite('support', person.email);
  expect((await change({ disabled: true })).body).toMatchObject({ disabled: true });
  expect((await call(api, 'get', '/users', person.cookie)).status).toBe(401);
  expect((await open(token)).status).toBe(404);
});

it('a new role withdraws an open invite, which would bring the old role back', async () => {
  const person = await addAdmin(api, 'admin');
  const { token } = await invite('admin', person.email);
  const change = (body: object) => call(api, 'patch', `/admins/${person.id}`, owner).send(body);
  await change({ role: 'admin' });
  expect((await open(token)).status).toBe(200);
  expect((await change({ role: 'viewer' })).body).toMatchObject({ role: 'viewer' });
  expect((await open(token)).status).toBe(404);
});

it('writes down which role an accepted invite replaced', async () => {
  const person = await addAdmin(api, 'viewer');
  const { token } = await invite('editor', person.email);
  await accept(token);
  const entry = await api.db.orm.public.AuditEntry.where({ action: 'invite.accept' })
    .orderBy((row) => row.id.desc())
    .first();
  expect(entry).toMatchObject({
    target: `admin:${person.id}`,
    changes: { role: { from: 'viewer', to: 'editor' } },
  });
});

it('lists admins and open invites, without anything secret', async () => {
  const { email, id } = await invite('viewer');
  const reply = await call(api, 'get', '/admins', owner);
  const { admins, invites } = reply.body as { admins: object[]; invites: object[] };
  expect(invites).toContainEqual(expect.objectContaining({ id, email, role: 'viewer' }));
  expect(Object.keys(admins[0] ?? {}).sort()).toEqual([
    'createdAt',
    'disabled',
    'email',
    'id',
    'name',
    'role',
  ]);
});

it('says when the mail was not sent, and keeps the invite', async () => {
  const email = 'unlucky@team.example.com';
  const { mailer } = api;
  const works = { ...mailer };
  mailer.send = () => Promise.reject(new Error(`mailbox ${email} is full`));
  const reply = await call(api, 'post', '/invites', owner).send({ email, role: 'viewer' });
  Object.assign(mailer, works);
  expect(reply.status).toBe(502);
  expect(await api.db.orm.public.AdminInvite.first({ email })).not.toBeNull();
  expect(api.log.join('\n')).not.toContain(email);
});
