import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { z } from 'zod';

import { seedDemo } from '../scripts/seed-demo.ts';
import { endpoints } from '../src/contract/index.ts';
import { signIn, startApi, type TestApi } from './api.ts';

/*
 * The app and the API have their own schemas. Here the app's schemas read real answers of the API, so
 * a change on one side that the other side does not know fails.
 */

const appSource = inject('appSource');

type Parser = (body: unknown) => unknown;
type AppModule = Record<string, unknown>;

const ANYTHING: Parser = (body) => body;

/** `undefined` when the project was created without the module that holds the schema. */
async function appModule(file: string): Promise<AppModule | undefined> {
  const absolute = path.join(appSource, file);
  return existsSync(absolute)
    ? ((await import(/* @vite-ignore */ absolute)) as AppModule)
    : undefined;
}

/** The app drops what it does not know. A schema that finds everything must also find something. */
function parser(module: AppModule | undefined, name: string, list?: string): Parser | undefined {
  if (!module) {
    return undefined;
  }
  const schema = module[name];
  if (!(typeof schema === 'object' && schema !== null && 'parse' in schema)) {
    throw new Error(`The app has no schema ${name} any more`);
  }
  const { parse } = schema as { parse: Parser };
  return (body) => {
    const result = parse(body);
    if (list !== undefined) {
      expect((result as Record<string, unknown[]>)[list]).not.toHaveLength(0);
    }
    return result;
  };
}

type Account = Awaited<ReturnType<typeof signIn>>;

type Case = {
  /** A function when something has to be there first. */
  path?: string | ((user: Account) => Promise<string>);
  body?: (user: Account) => object;
  parse: Parser | undefined;
  /** The account is of no use after it. The other cases share one: the API limits registrations. */
  endsSession?: true;
};

const auth = await appModule('features/auth/api/schemas.ts');
const user = await appModule('features/auth/types/index.ts');
const items = await appModule('features/items/types/index.ts');
const config = await appModule('services/remote-config/appConfig.ts');
const cms = await appModule('services/cms/schemas.ts');

/** The app reads content with functions that skip a wrong entry, so nothing may be missing after. */
const parseContentPage: Parser | undefined =
  cms &&
  ((body) => {
    const read = cms['parseCmsEntries'] as (type: string, raw: unknown) => { items: unknown[] };
    const sent = (body as { items: unknown[] }).items;
    expect(sent).not.toHaveLength(0);
    expect(read('announcement', body).items).toHaveLength(sent.length);
  });

const texts = { en: { title: 'Hello', body: 'Welcome' } };
const notify = ({ id: userId }: Account) =>
  api.db.orm.public.Notification.create({ userId, topic: 'news', texts, link: 'items/5' });

const settings = z.strictObject({ news: z.boolean() });
const success = z.strictObject({ success: z.literal(true) });
const tokens = z.object({ accessToken: z.string(), refreshToken: z.string() });

const cases: Record<string, Case> = {
  'auth.login': {
    body: ({ username, password }) => ({ username, password, expiresInMins: 60 }),
    parse: parser(auth, 'LoginResponseSchema'),
  },
  // The app keeps this schema private, in services/http/client.ts.
  'auth.refresh': {
    body: ({ refreshToken }) => ({ refreshToken }),
    parse: (body) => tokens.parse(body),
  },
  'auth.logout': {
    endsSession: true,
    body: ({ refreshToken }) => ({ refreshToken }),
    parse: parser(auth, 'SuccessResponseSchema'),
  },
  'auth.me': { parse: parser(user, 'UserSchema') },
  'auth.setPhoto': {
    // One black point.
    body: () => ({ data: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }),
    parse: parser(user, 'UserSchema'),
  },
  'auth.forgotPassword': {
    body: ({ email }) => ({ email }),
    parse: parser(auth, 'SuccessResponseSchema'),
  },
  'auth.otpVerify': {
    body: ({ email }) => ({ target: email, code: '123456', purpose: 'register' }),
    parse: parser(auth, 'OtpVerifyResponseSchema'),
  },
  'auth.otpResend': {
    body: ({ email }) => ({ target: email, purpose: 'register' }),
    parse: parser(auth, 'OtpResendResponseSchema'),
  },
  'auth.resetPassword': {
    body: ({ email, password }) => ({ email, password, code: '123456' }),
    parse: parser(auth, 'SuccessResponseSchema'),
  },
  'auth.changePassword': {
    endsSession: true,
    body: ({ password }) => ({ currentPassword: password, password: 'new-horse-22' }),
    parse: (body) => tokens.parse(body),
  },
  'auth.deleteAccount': {
    endsSession: true,
    body: ({ password }) => ({ password }),
    parse: parser(auth, 'SuccessResponseSchema'),
  },
  'users.add': {
    body: () => ({
      firstName: 'New',
      lastName: 'Person',
      username: 'new-person',
      email: 'new-person@example.com',
      password: 'correct-horse-1',
    }),
    parse: parser(auth, 'RegisterResponseSchema'),
  },
  'users.update': {
    body: ({ email }) => ({ firstName: 'Nour', lastName: 'Adel', email }),
    parse: parser(user, 'UserSchema'),
  },
  // The app gets its own schemas with its list, in T18.H3.
  'notifications.list': {
    path: async (user) => {
      await notify(user);
      return '/notifications';
    },
    parse: (body) =>
      z
        .strictObject({
          notifications: z
            .array(
              z.strictObject({
                id: z.number(),
                title: z.string(),
                body: z.string(),
                link: z.string().nullable(),
                topic: z.enum(['news', 'account']),
                read: z.boolean(),
                createdAt: z.string(),
              }),
            )
            .min(1),
          next: z.number().nullable(),
        })
        .parse(body),
  },
  'notifications.unreadCount': {
    parse: (body) => z.strictObject({ unread: z.number() }).parse(body),
  },
  'notifications.read': {
    path: async (user) => `/notifications/${(await notify(user)).id}/read`,
    parse: (body) => success.parse(body),
  },
  'notifications.readAll': { parse: (body) => success.parse(body) },
  'notifications.remove': {
    path: async (user) => `/notifications/${(await notify(user)).id}`,
    parse: (body) => success.parse(body),
  },
  'support.send': {
    body: () => ({ topic: 'bug', message: 'It stops' }),
    parse: (body) => success.parse(body),
  },
  'notifications.settings': { parse: (body) => settings.parse(body) },
  'notifications.updateSettings': {
    body: () => ({ news: true }),
    parse: (body) => settings.parse(body),
  },
  'products.list': {
    path: '/products?limit=20&skip=0',
    parse: parser(items, 'ItemsPageSchema', 'products'),
  },
  'products.search': {
    path: '/products/search?q=lipstick&limit=20&skip=0',
    parse: parser(items, 'ItemsPageSchema', 'products'),
  },
  'products.get': { path: '/products/1', parse: parser(items, 'ItemSchema') },
  'products.add': {
    body: () => ({ title: 'Lamp', price: 9, description: 'Bright', category: 'home', quantity: 1 }),
    parse: parser(items, 'CreatedItemSchema'),
  },
  'products.categories': { parse: ANYTHING },
  'products.update': {
    path: '/products/1',
    body: () => ({ price: 10 }),
    parse: parser(items, 'ItemSchema'),
  },
  'products.remove': { path: '/products/2', parse: parser(items, 'ItemSchema') },
  'appConfig.get': { parse: parser(config, 'AppConfigSchema') },
  'content.list': { path: '/content/announcement?locale=ar', parse: parseContentPage },
  'content.get': {
    path: '/content/announcement/welcome?locale=ar',
    parse:
      cms &&
      ((body) =>
        (cms['parseCmsEntry'] as (type: string, raw: unknown) => unknown)('announcement', body)),
  },
  // The app does not call it. It is for Docker and load balancers.
  'health.get': { parse: ANYTHING },
};

let api: TestApi;
let shared: Account | undefined;
beforeAll(async () => {
  api = await startApi();
  await seedDemo(api.db, 'dev');
});
afterAll(() => api.stop());

const appProducts = path.join(appSource, '../backend/seed/products.json');

it.runIf(existsSync(appProducts))(
  'has the same products as the local backend of the app',
  async () => {
    const own = new URL('../seed/products.json', import.meta.url);

    expect(await readFile(own, 'utf8')).toBe(await readFile(appProducts, 'utf8'));
  },
);

it('AC-B-2: has a case for every endpoint', () => {
  expect(Object.keys(cases).sort()).toEqual(endpoints.map(({ id }) => id).sort());
});

it.for(endpoints)('AC-B-2: the app understands the answer of $id', async (endpoint, { skip }) => {
  const { path: given, body, parse, endsSession } = cases[endpoint.id] ?? { parse: undefined };
  if (!parse) {
    return skip('this project was created without the module that reads it');
  }
  const account = endsSession ? await signIn(api) : (shared ??= await signIn(api));
  const path = typeof given === 'function' ? await given(account) : given;
  const url = `/api/v1${path ?? endpoint.path.replace(':id', String(account.id))}`;
  const request = api.request[endpoint.method](url);
  if (endpoint.access === 'user') {
    void request.set('Authorization', `Bearer ${account.accessToken}`);
  }
  const reply = await request.send(body?.(account));
  expect(reply.status).toBe(endpoint.status);
  expect(() => parse(reply.body)).not.toThrow();
});
