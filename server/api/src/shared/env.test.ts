import { expect, it } from 'vitest';

import { loadEnv } from './env.ts';

const valid = {
  DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/tempo',
  AUTH_SECRET: 'a'.repeat(32),
};

const PORTAL = 'https://portal.example.com';
const SECRET = 'p'.repeat(32);

it('fills in the defaults', () => {
  expect(loadEnv(valid)).toMatchObject({
    APP_ENV: 'dev',
    PORT: 4000,
    ACCESS_TOKEN_MINUTES: 15,
    REFRESH_TOKEN_DAYS: 30,
    TRUST_PROXY: 0,
  });
});

it('treats an empty value as not set', () => {
  expect(loadEnv({ ...valid, PORT: '', PORTAL_ORIGIN: '' })).toMatchObject({ PORT: 4000 });
});

it.each([
  ['Strapi without its address', { CMS_SOURCE: 'strapi' }, 'STRAPI_URL'],
  ['Strapi without a token', { CMS_SOURCE: 'strapi' }, 'STRAPI_TOKEN'],
  ['Strapi without a link for the team', { CMS_SOURCE: 'strapi' }, 'STRAPI_ADMIN_URL'],
  ['a missing secret', { AUTH_SECRET: undefined }, 'AUTH_SECRET'],
  ['a short secret', { AUTH_SECRET: 'too-short' }, 'AUTH_SECRET'],
  ['a wrong port', { PORT: 'http' }, 'PORT'],
  ['an unknown environment', { APP_ENV: 'production' }, 'APP_ENV'],
  ['prod without mail', { APP_ENV: 'prod' }, 'MAIL_URL'],
  ['staging without mail', { APP_ENV: 'staging' }, 'MAIL_URL'],
  ['a portal without its secret', { PORTAL_ORIGIN: PORTAL }, 'PORTAL_SECRET'],
  ['a portal without its address', { PORTAL_SECRET: SECRET }, 'PORTAL_ORIGIN'],
  ['a short portal secret', { PORTAL_ORIGIN: PORTAL, PORTAL_SECRET: 'short' }, 'PORTAL_SECRET'],
  [
    'an address that is more than an origin',
    { PORTAL_ORIGIN: `${PORTAL}/`, PORTAL_SECRET: SECRET },
    'PORTAL_ORIGIN',
  ],
  [
    'a portal in prod without https',
    {
      APP_ENV: 'prod',
      MAIL_URL: 'smtp://mail:25',
      PORTAL_ORIGIN: 'http://portal.example.com',
      PORTAL_SECRET: SECRET,
    },
    'PORTAL_ORIGIN',
  ],
  [
    'a portal in prod without a place for pictures',
    {
      APP_ENV: 'prod',
      MAIL_URL: 'smtp://mail:25',
      PORTAL_ORIGIN: PORTAL,
      PORTAL_SECRET: SECRET,
    },
    'MEDIA_URL',
  ],
  ['a bucket without its keys', { MEDIA_URL: 's3://pictures' }, 'MEDIA_KEY_ID'],
  ['a place for pictures that is neither', { MEDIA_URL: 'https://x.example' }, 'MEDIA_URL'],
])('refuses %s and names the variable', (_case, change, name) => {
  expect(() => loadEnv({ ...valid, ...change })).toThrow(name);
});

it('never prints a value', () => {
  expect(() => loadEnv({ ...valid, AUTH_SECRET: 'hunter2' })).toThrow(
    expect.not.objectContaining({ message: expect.stringContaining('hunter2') as string }) as Error,
  );
});
