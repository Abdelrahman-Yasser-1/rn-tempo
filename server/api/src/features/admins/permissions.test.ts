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

type Rule = Readonly<{
  roles: readonly Role[];
  path: () => string | Promise<string>;
  body?: () => object;
  status?: number;
}>;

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
