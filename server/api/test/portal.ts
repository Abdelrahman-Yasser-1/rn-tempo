import { TOTP } from 'otpauth';

import type { Role } from '../src/contract/admin/roles.ts';
import { saveAccount } from '../src/features/admins/accounts.ts';
import { createSecondFactor } from '../src/features/admins/second-factor.ts';
import { hashPassword } from '../src/shared/secrets.ts';
import { startApi, type TestApi } from './api.ts';

export const PORTAL = 'https://portal.example.com';
const SECRET = 'p'.repeat(32);
export const PASSWORD = 'correct horse battery';

export const portalEnv = { PORTAL_ORIGIN: PORTAL, PORTAL_SECRET: SECRET };
export const startPortal = (env: Readonly<Record<string, string>> = {}) =>
  startApi({ ...portalEnv, ...env });

/** What an authenticator app shows for this key. */
export const codeFor = (api: TestApi, key: string) =>
  new TOTP({ secret: key }).generate({ timestamp: api.now().getTime() });

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Sends a request the way the portal does in a browser. */
export function call(api: TestApi, method: Method, path: string, cookie = '') {
  return api.request[method](`/api/v1/admin${path}`).set('Origin', PORTAL).set('Cookie', cookie);
}

let count = 0;

/** An account in the database, with the key that is on this person's phone. */
export async function addAdmin(api: TestApi, role: Role) {
  count += 1;
  const factor = createSecondFactor(SECRET);
  const secondFactor = factor.create();
  const email = `${role}${count}@team.example.com`;
  const { id } = await saveAccount(api.db.orm.public, {
    email,
    name: `The ${role}`,
    role,
    passwordHash: await hashPassword(PASSWORD),
    secondFactor,
    lastStep: 0,
  });
  const { key } = factor.setup(secondFactor, email);
  return { id, email, key, password: PASSWORD };
}

type Person = Awaited<ReturnType<typeof addAdmin>>;

export function signInAs(api: TestApi, { email, password, key }: Person) {
  return call(api, 'post', '/session').send({ email, password, code: codeFor(api, key) });
}

/** Returns the cookie as the browser sends it back. */
export async function cookieOf(api: TestApi, person: Person): Promise<string> {
  const reply = await signInAs(api, person);
  const cookie = reply.get('Set-Cookie')?.[0]?.split(';')[0];
  if (reply.status !== 200 || cookie === undefined) {
    throw new Error(`sign-in answered ${reply.status}`);
  }
  return cookie;
}

export async function enter(api: TestApi, role: Role) {
  const person = await addAdmin(api, role);
  return { ...person, cookie: await cookieOf(api, person) };
}
