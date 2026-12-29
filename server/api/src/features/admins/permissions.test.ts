import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, startApi, type TestApi } from '../../../test/api.ts';
import { addAdmin, call, enter, portalEnv } from '../../../test/portal.ts';
import { adminEndpoints } from '../../contract/admin/index.ts';
import { ROLES, type Role } from '../../contract/admin/roles.ts';

let api: TestApi;
const cookies = new Map<Role, string>();

beforeAll(async () => {
  api = await startApi(portalEnv);
  for (const role of ROLES) {
    cookies.set(role, (await enter(api, role)).cookie);
  }
});

afterAll(() => api.stop());

const versions = { ios: '1.0.0', android: '1.0.0' };
const settings = {
  minSupportedVersion: versions,
  latestVersion: versions,
  maintenance: { enabled: false },
  storeUrls: { ios: '', android: '' },
};

/** A new user or admin for each try, because some calls can only work once. */
const userId = async () => (await register(api)).id;
const adminId = async () => (await addAdmin(api, 'viewer')).id;
let invited = 0;
const invite = () => ({ email: `invited${(invited += 1)}@team.example.com`, role: 'viewer' });
async function inviteId(): Promise<number> {
  const reply = await call(api, 'post', '/invites', cookies.get('owner')).send(invite());
  return (reply.body as { id: number }).id;
}

let entries = 0;
/** An entry that somebody only started. */
async function entryId(): Promise<number> {
  const reply = await call(api, 'post', '/content', cookies.get('owner')).send(newEntry());
  return (reply.body as { id: number }).id;
}
const newEntry = () => ({
  type: 'announcement',
  slug: `entry-${(entries += 1)}`,
  values: { en: { title: 'Hello' } },
});
async function publishedId(): Promise<number> {
  const id = await entryId();
  await call(api, 'post', `/content/${id}/publish`, cookies.get('owner')).send({ version: 1 });
  return id;
}
const fields = [{ name: 'title', kind: 'text', label: 'Title' }];
let types = 0;
const newType = () => ({ name: `type-${(types += 1)}`, fields });
async function typeName(): Promise<string> {
  const type = newType();
  await call(api, 'post', '/content-types', cookies.get('owner')).send(type);
  return type.name;
}
const newNotification = () => ({
  to: null,
  topic: 'news',
  texts: { en: { title: 'Hello', body: 'Text' } },
});
async function notificationId(): Promise<number> {
  const owner = cookies.get('owner');
  const reply = await call(api, 'post', '/notifications', owner).send(newNotification());
  return (reply.body as { id: number }).id;
}
/** All from one person: the API limits registrations. */
let writer: Promise<number> | undefined;
async function messageId(change: object = {}): Promise<number> {
  writer ??= userId();
  const { SupportMessage } = api.db.orm.public;
  const row = { userId: await writer, topic: 'bug', message: 'It stops', ...change };
  return (await SupportMessage.create(row)).id;
}
const PIXEL = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

type Rule = Readonly<{
  roles: readonly Role[];
  path: () => string | Promise<string>;
  body?: () => object;
  status?: number;
}>;

const READERS = ['owner', 'admin', 'editor', 'viewer'] as const;
const WRITERS = ['owner', 'admin', 'editor'] as const;

/**
 * Written by hand from the table in the documentation. Never build it from `ROLE_PERMISSIONS`: it
 * would then agree with every mistake in there.
 */
const rules: Readonly<Record<string, Rule>> = {
  'overview.get': { roles: ['owner', 'admin', 'viewer'], path: () => '/overview' },
  'portalUsers.list': { roles: ['owner', 'admin', 'support'], path: () => '/users' },
  'portalUsers.get': {
    roles: ['owner', 'admin', 'support'],
    path: async () => `/users/${await userId()}`,
  },
  'portalUsers.update': {
    roles: ['owner', 'admin'],
    path: async () => `/users/${await userId()}`,
    body: () => ({ disabled: true }),
  },
  'portalUsers.revokeSessions': {
    roles: ['owner', 'admin', 'support'],
    path: async () => `/users/${await userId()}/sessions`,
  },
  'portalNotifications.list': {
    roles: ['owner', 'admin', 'support'],
    path: () => '/notifications',
  },
  'portalNotifications.audience': {
    roles: ['owner', 'admin'],
    path: () => '/notifications/audience?topic=news',
  },
  'portalNotifications.get': {
    roles: ['owner', 'admin', 'support'],
    path: async () => `/notifications/${await notificationId()}`,
  },
  'portalNotifications.send': {
    roles: ['owner', 'admin'],
    path: () => '/notifications',
    body: newNotification,
    status: 201,
  },
  'portalNotifications.takeBack': {
    roles: ['owner', 'admin'],
    path: async () => `/notifications/${await notificationId()}/take-back`,
  },
  'portalSupport.list': {
    roles: ['owner', 'admin', 'support'],
    path: () => '/support/messages',
  },
  'portalSupport.get': {
    roles: ['owner', 'admin', 'support'],
    path: async () => `/support/messages/${await messageId()}`,
  },
  'portalSupport.close': {
    roles: ['owner', 'admin', 'support'],
    path: async () => `/support/messages/${await messageId()}/close`,
  },
  'portalSupport.reopen': {
    roles: ['owner', 'admin', 'support'],
    path: async () => `/support/messages/${await messageId({ closedAt: new Date() })}/reopen`,
  },
  'portalConfig.get': { roles: ['owner', 'admin'], path: () => '/app-config' },
  'portalConfig.update': {
    roles: ['owner', 'admin'],
    path: () => '/app-config',
    body: () => settings,
  },
  'portalFlags.update': {
    roles: ['owner', 'admin'],
    path: () => '/flags',
    body: () => ({ flags: { newHome: true } }),
  },
  'portalThemes.update': {
    roles: ['owner', 'admin'],
    path: () => '/themes',
    body: () => ({ themes: [] }),
  },
  'portalContent.list': { roles: READERS, path: () => '/content' },
  'portalContent.get': { roles: READERS, path: async () => `/content/${await entryId()}` },
  'portalContent.versions': {
    roles: READERS,
    path: async () => `/content/${await entryId()}/versions`,
  },
  'portalContent.version': {
    roles: READERS,
    path: async () => `/content/${await entryId()}/versions/1`,
  },
  'portalContent.add': { roles: WRITERS, path: () => '/content', body: newEntry, status: 201 },
  'portalContent.save': {
    roles: WRITERS,
    path: async () => `/content/${await entryId()}`,
    body: () => ({ version: 1, values: {} }),
  },
  'portalContent.publish': {
    roles: WRITERS,
    path: async () => `/content/${await entryId()}/publish`,
    body: () => ({ version: 1 }),
  },
  'portalContent.unpublish': {
    roles: WRITERS,
    path: async () => `/content/${await publishedId()}/unpublish`,
  },
  'portalContent.restore': {
    roles: WRITERS,
    path: async () => `/content/${await entryId()}/restore`,
    body: () => ({ version: 1, number: 1 }),
  },
  'portalContent.remove': { roles: WRITERS, path: async () => `/content/${await entryId()}` },
  'media.add': {
    roles: WRITERS,
    path: () => '/media',
    body: () => ({ data: PIXEL }),
    status: 201,
  },
  'contentTypes.list': { roles: READERS, path: () => '/content-types' },
  'contentTypes.add': {
    roles: ['owner', 'admin'],
    path: () => '/content-types',
    body: newType,
    status: 201,
  },
  'contentTypes.update': {
    roles: ['owner', 'admin'],
    path: async () => `/content-types/${await typeName()}`,
    body: () => ({ fields, seen: [{ ...fields[0], required: false, locked: false }] }),
  },
  'contentTypes.remove': {
    roles: ['owner', 'admin'],
    path: async () => `/content-types/${await typeName()}`,
  },
  'admins.list': { roles: ['owner'], path: () => '/admins' },
  'admins.update': {
    roles: ['owner'],
    path: async () => `/admins/${await adminId()}`,
    body: () => ({ role: 'support' }),
  },
  'invites.add': { roles: ['owner'], path: () => '/invites', body: invite, status: 201 },
  'invites.remove': { roles: ['owner'], path: async () => `/invites/${await inviteId()}` },
  'audit.list': { roles: ['owner', 'viewer'], path: () => '/audit' },
};

const guarded = adminEndpoints.filter(({ access }) => typeof access === 'object');

it('has a rule for every endpoint that needs a permission', () => {
  expect(guarded.map(({ id }) => id).sort()).toEqual(Object.keys(rules).sort());
});

it.each(guarded.flatMap((endpoint) => ROLES.map((role) => ({ ...endpoint, role }))))(
  'AC-B-5: $role calls $id',
  async ({ id, method, role }) => {
    const rule = rules[id];
    if (!rule) {
      throw new Error(`no rule for ${id}`);
    }
    const reply = await call(api, method, await rule.path(), cookies.get(role)).send(rule.body?.());
    expect(reply.status).toBe(rule.roles.includes(role) ? (rule.status ?? 200) : 403);
  },
);

it.each(guarded)('$id answers 401 to nobody, also with wrong input', async ({ method, path }) => {
  const reply = await call(api, method, path.replace('/admin', '').replace(':id', 'x')).send({});
  expect(reply.status).toBe(401);
});

it('AC-B-11: tells an editor nothing about the input or the row', async () => {
  const cookie = cookies.get('editor');
  for (const [method, path] of [
    ['get', '/users/999999'],
    ['patch', '/users/not-a-number'],
    ['put', '/app-config'],
    ['put', '/flags'],
    ['put', '/themes'],
    ['patch', '/admins/999999'],
  ] as const) {
    const reply = await call(api, method, path, cookie).send({ wrong: true });
    expect(reply.body).toEqual({
      type: 'about:blank',
      title: 'Your role does not allow this',
      status: 403,
    });
  }
});

it('gives nothing to a role that this version does not know', async () => {
  const { id, cookie } = await enter(api, 'viewer');
  await api.db.orm.public.Admin.where({ id }).updateAll({ role: 'superuser' });
  expect((await call(api, 'get', '/overview', cookie)).status).toBe(403);
});
