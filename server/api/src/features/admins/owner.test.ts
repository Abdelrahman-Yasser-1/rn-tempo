import { afterAll, beforeAll, expect, it } from 'vitest';

import type { TestApi } from '../../../test/api.ts';
import { call, codeFor, enter, portalEnv, startPortal } from '../../../test/portal.ts';
import { createOwner } from './owner.ts';
import { createSecondFactor } from './second-factor.ts';

let api: TestApi;

beforeAll(async () => {
  api = await startPortal();
});

afterAll(() => api.stop());

const password = 'the first password';

/** Runs the command and answers its question like a person with a phone. */
async function run(email: string, answer?: string) {
  let key = '';
  const deps = {
    db: api.db,
    clock: api.now,
    factor: createSecondFactor(portalEnv.PORTAL_SECRET),
  };
  const result = await createOwner(deps, { email, name: 'Omar', password }, (setup) => {
    key = setup.key;
    return Promise.resolve(answer ?? codeFor(api, key));
  });
  return { result, key };
}

const signIn = (email: string, key: string) =>
  call(api, 'post', '/session').send({ email, password, code: codeFor(api, key) });

it('AC-B-7: the command makes an owner who can sign in', async () => {
  const { result, key } = await run('omar@team.example.com');
  expect(result).toBe('created');
  api.wait(30);
  const reply = await signIn('omar@team.example.com', key);
  expect(reply.body).toMatchObject({ role: 'owner' });
  const [entry] = await api.db.orm.public.AuditEntry.where({ action: 'admin.create-owner' }).all();
  expect(entry).toMatchObject({ adminName: 'command line', adminId: null });
});

it('saves nothing after a wrong code', async () => {
  expect((await run('typo@team.example.com', '000000')).result).toBe('wrong code');
  expect(await api.db.orm.public.Admin.first({ email: 'typo@team.example.com' })).toBeNull();
});

it('lets an owner who lost the phone back in, and ends the old sessions', async () => {
  const old = await enter(api, 'owner');
  const { result, key } = await run(old.email);
  expect(result).toBe('replaced');
  expect((await call(api, 'get', '/session', old.cookie)).status).toBe(401);
  api.wait(30);
  expect((await signIn(old.email, old.key)).status).toBe(401);
  expect((await signIn(old.email, key)).status).toBe(200);
});
