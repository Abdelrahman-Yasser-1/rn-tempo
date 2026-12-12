import { BRAND } from './brand.ts';
import { SHOP_DEMO_PRESET, shopDemo } from './demo-preset.ts';
import type { BackendInput } from './schema.ts';

/** A starting point for a new backend, as the desktop app lists it. */
export interface PresetInfo {
  id: string;
  name: string;
  description: string;
}

export const presets: readonly PresetInfo[] = [
  { id: 'empty', name: 'Blank', description: 'No collections and no endpoints. Start from scratch.' },
  {
    id: 'crud-starter',
    name: 'CRUD starter',
    description: 'A tasks collection with three rows and the usual endpoints: list, search, get, create, update and delete.',
  },
  {
    id: 'tempo-template',
    name: 'Mobile app',
    description:
      `Everything the ${BRAND.product.templateAppName} calls (contract C13): sign-in, refresh, profile, users, 100 products, OTP and app-config, plus media upload, a stats handler and an announcement content type (What's new). Sign in as emilys / emilyspass.`,
  },
  { id: 'products', name: 'Products', description: 'A small products collection with list, search, get and create endpoints.' },
  {
    id: SHOP_DEMO_PRESET,
    name: 'Shop API demo',
    description:
      'A sample shop that uses every feature once: scenarios, a handler, app users, content in English and Arabic, media, realtime, GraphQL, saved requests with tests and two environments. Sign in as sam / sampass.',
  },
];

/** What a preset writes next to `backend.json`: a path inside the backend folder and its text. */
export interface PresetFile {
  path: string;
  text: string;
}

// ---- App template (vendored template endpoint data, refreshed by hand; tests check the shapes)

const CATALOG_SIZE = 100;
const CATEGORIES = ['beauty', 'fragrances', 'furniture', 'groceries'] as const;

/** Item `n` exactly as the template's mock builds it (`api/endpoints/products.ts`). */
export function templateProduct(n: number): Record<string, unknown> {
  const title = `Product ${String(n)}`;
  return {
    id: n,
    title,
    description: `Description of product ${String(n)}`,
    price: 5 + n,
    category: CATEGORIES[(n - 1) % CATEGORIES.length] ?? 'beauty',
    thumbnail: `https://dummyjson.com/image/200x200?text=${encodeURIComponent(title)}`,
    rating: 3 + (n % 20) / 10,
    stock: 10 + (n % 50),
  };
}

/** The mock app configuration (`api/endpoints/appConfig.ts`): nothing blocks, no flag overrides. */
const APP_CONFIG = {
  minSupportedVersion: { ios: '0.0.0', android: '0.0.0' },
  latestVersion: { ios: '1.0.0', android: '1.0.0' },
  maintenance: { enabled: false },
  flags: {},
  storeUrls: {
    ios: 'https://apps.apple.com/app/id0000000000',
    android: 'https://play.google.com/store/apps/details?id=com.rntempo.app',
  },
};

const STATS_HANDLER = `// GET /stats/summary: how many products and users exist.
// A handler is trusted JavaScript that runs in a worker thread (not a sandbox); this one only reads counts.
export default async function (ctx) {
  const products = await ctx.db.count('products');
  const users = await ctx.users.count();
  ctx.log.info('stats summary', { products, users });
  return { products, users };
}
`;

type RawEndpoints = NonNullable<BackendInput['endpoints']>;
const NO_WRAP = (endpoints: RawEndpoints): RawEndpoints => endpoints.map((endpoint) => ({ ...endpoint, wrap: 'none' }));

function tempoTemplate(name: string): { definition: BackendInput; files: PresetFile[] } {
  const crud = { type: 'crud' as const, collection: 'products', tags: ['products'] };
  const definition: BackendInput = {
    name,
    port: 8443,
    https: true,
    auth: {
      // The same demo account as the mock (public test data, never a real credential).
      seedUsers: [
        {
          username: 'emilys',
          password: 'emilyspass',
          email: 'emily.johnson@x.dummyjson.com',
          firstName: 'Emily',
          lastName: 'Johnson',
          gender: 'female',
          image: 'https://dummyjson.com/icon/emilys/128',
        },
      ],
    },
    content: { locales: ['en', 'ar'], defaultLocale: 'en' },
    contentTypes: [
      {
        name: 'announcement',
        label: 'Announcement',
        localized: true,
        fields: [
          { name: 'title', type: 'string', label: 'Title', required: true },
          { name: 'body', type: 'richText', label: 'Body (Markdown)' },
          { name: 'image', type: 'media', label: 'Image' },
          { name: 'ctaLabel', type: 'string', label: 'Button label' },
          { name: 'ctaUrl', type: 'string', label: 'Button link' },
        ],
        // The "What's new" screen of the template (WS16) reads these through GET /content/announcement?locale=.
        seed: [
          {
            slug: 'welcome',
            status: 'published',
            values: {
              en: {
                title: `Welcome to ${BRAND.product.templateAppShortName}`,
                body: `This is a **local announcement** served by your ${BRAND.product.name}.\n\n- Edit it in the Content tab\n- Publish, schedule or unpublish it`,
                ctaLabel: 'Learn more',
                ctaUrl: 'https://example.com/whats-new',
              },
              ar: {
                title: `مرحبًا بك في ${BRAND.product.templateAppShortName}`,
                body: `هذا **إعلان محلي** يقدّمه ${BRAND.product.name}.\n\n- عدّله من تبويب المحتوى\n- انشره أو جدوِله أو ألغِ نشره`,
                ctaLabel: 'اعرف المزيد',
                ctaUrl: 'https://example.com/whats-new',
              },
            },
          },
        ],
      },
    ],
    collections: [
      {
        name: 'products',
        fields: [
          { name: 'title', type: 'string', required: true, default: '' },
          { name: 'description', type: 'string', required: true, default: '' },
          { name: 'price', type: 'number', required: true, default: 0 },
          { name: 'category', type: 'string', required: true, default: '' },
          { name: 'thumbnail', type: 'string', required: true, default: String(templateProduct(CATALOG_SIZE + 1).thumbnail) },
          { name: 'rating', type: 'number', required: true, default: 0 },
          { name: 'stock', type: 'number', required: true, default: 0 },
        ],
        seed: 'products.json',
      },
    ],
    // C13 answers are unwrapped: `wrap: "none"` keeps them so even when a backend-wide wrapper is added later.
    endpoints: NO_WRAP([
      { id: 'auth.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login', summary: 'Sign in', tags: ['auth'] },
      { id: 'auth.refresh', type: 'auth', action: 'refresh', method: 'POST', path: '/auth/refresh', summary: 'Trade a refresh token for new tokens', tags: ['auth'] },
      { id: 'auth.me', type: 'auth', action: 'me', method: 'GET', path: '/auth/me', auth: 'bearer', summary: 'The signed-in user', tags: ['auth'] },
      { id: 'auth.forgotPassword', type: 'auth', action: 'forgotPassword', method: 'POST', path: '/auth/forgot-password', summary: 'Send a password reset code', tags: ['auth'] },
      { id: 'auth.otpVerify', type: 'auth', action: 'otpVerify', method: 'POST', path: '/auth/otp/verify', summary: 'Check a one-time code', tags: ['auth'] },
      { id: 'auth.otpResend', type: 'auth', action: 'otpResend', method: 'POST', path: '/auth/otp/resend', summary: 'Send a new one-time code', tags: ['auth'] },
      // Like the mock (and dummyjson): the user is echoed with dummyjson's id for a new user and nothing is stored, so
      // registering a name that exists (the demo account) works. Change it to `type: "users", action: "add"` to store users.
      {
        id: 'users.add',
        type: 'static',
        method: 'POST',
        path: '/users/add',
        status: 201,
        body: {
          id: 209,
          username: '{{body.username}}',
          email: '{{body.email}}',
          firstName: '{{body.firstName}}',
          lastName: '{{body.lastName}}',
          gender: 'female',
          image: 'https://dummyjson.com/icon/emilys/128',
        },
        summary: 'Register a user (echoes it, stores nothing)',
        tags: ['users'],
      },
      { id: 'users.update', type: 'users', action: 'update', method: 'PUT', path: '/users/:id', auth: 'bearer', summary: 'Update a user', tags: ['users'] },
      // `/products/search` is the same list with `q`; it is listed before `/products/:id` (static segments win anyway).
      { ...crud, id: 'products.search', action: 'list', method: 'GET', path: '/products/search', searchFields: ['title'], summary: 'Search products by title' },
      { ...crud, id: 'products.list', action: 'list', method: 'GET', path: '/products', summary: 'List products' },
      { ...crud, id: 'products.get', action: 'get', method: 'GET', path: '/products/:id', summary: 'Get one product' },
      {
        ...crud,
        id: 'products.create',
        action: 'create',
        method: 'POST',
        path: '/products',
        aliases: ['/products/add'],
        unknownFields: 'strip',
        summary: 'Add a product',
      },
      // The app configuration is a static body: edit it in the Endpoints tab (or backend.json) to flip maintenance or flags.
      {
        id: 'appConfig.get',
        type: 'static',
        method: 'GET',
        path: '/app-config',
        body: APP_CONFIG,
        summary: 'Remote app configuration',
        tags: ['app-config'],
        scenarios: {
          maintenance: { body: { ...APP_CONFIG, maintenance: { enabled: true, message: 'Back soon.' } } },
          forceUpdate: { body: { ...APP_CONFIG, minSupportedVersion: { ios: '99.0.0', android: '99.0.0' } } },
        },
      },
      { id: 'media.upload', type: 'upload', method: 'POST', path: '/media/upload', summary: 'Upload a file', tags: ['media'] },
      { id: 'media.download', type: 'download', method: 'GET', path: '/media/:id', summary: 'Download a file', tags: ['media'] },
      { id: 'stats.summary', type: 'handler', method: 'GET', path: '/stats/summary', file: 'handlers/stats-summary.js', summary: 'Counts of products and users (a handler example)', tags: ['stats'] },
    ]),
  };
  const products = Array.from({ length: CATALOG_SIZE }, (_, index) => templateProduct(index + 1));
  return {
    definition,
    files: [
      { path: 'seed/products.json', text: `${JSON.stringify(products, null, 2)}\n` },
      { path: 'handlers/stats-summary.js', text: STATS_HANDLER },
    ],
  };
}

/** The usual five endpoints of a collection: list, search, get, create (plus `/add`), update and delete. */
export function crudEndpoints(collection: string, options: { basePath: string; addAlias?: boolean }): NonNullable<BackendInput['endpoints']> {
  const base = options.basePath;
  const id = (suffix: string): string => `${collection}.${suffix}`;
  return [
    { id: id('list'), type: 'crud', collection, action: 'list', method: 'GET', path: base, tags: [collection] },
    { id: id('search'), type: 'crud', collection, action: 'list', method: 'GET', path: `${base}/search`, tags: [collection] },
    { id: id('get'), type: 'crud', collection, action: 'get', method: 'GET', path: `${base}/:id`, tags: [collection] },
    {
      id: id('create'),
      type: 'crud',
      collection,
      action: 'create',
      method: 'POST',
      path: base,
      ...(options.addAlias === true ? { aliases: [`${base}/add`] } : {}),
      tags: [collection],
    },
    { id: id('update'), type: 'crud', collection, action: 'update', method: 'PUT', path: `${base}/:id`, tags: [collection] },
    { id: id('patch'), type: 'crud', collection, action: 'update', method: 'PATCH', path: `${base}/:id`, tags: [collection] },
    { id: id('delete'), type: 'crud', collection, action: 'delete', method: 'DELETE', path: `${base}/:id`, tags: [collection] },
  ];
}

// ---- CRUD starter: one collection with every CRUD route, so a new backend answers a full set of calls at once.

function crudStarter(name: string): { definition: BackendInput; files: PresetFile[] } {
  const definition: BackendInput = {
    name,
    port: 8443,
    https: true,
    collections: [
      {
        name: 'tasks',
        fields: [
          { name: 'title', type: 'string', required: true },
          { name: 'notes', type: 'string', default: '' },
          { name: 'done', type: 'boolean', default: false },
          { name: 'priority', type: 'number', default: 2 },
        ],
        seed: [
          { title: 'Try the list endpoint', notes: 'GET /tasks', done: true, priority: 1 },
          { title: 'Add a task', notes: 'POST /tasks with a title', done: false, priority: 2 },
          { title: 'Mark it done', notes: 'PATCH /tasks/:id with done: true', done: false, priority: 3 },
        ],
      },
    ],
    endpoints: crudEndpoints('tasks', { basePath: '/tasks' }),
  };
  return { definition, files: [] };
}

/** The definition and the extra files (seed data, handlers) of a preset that needs them; `undefined` for the others. */
export function presetBundle(id: string, name: string): { definition: BackendInput; files: PresetFile[] } | undefined {
  if (id === 'tempo-template') return tempoTemplate(name);
  if (id === 'crud-starter') return crudStarter(name);
  if (id === SHOP_DEMO_PRESET) return shopDemo(name);
  return undefined;
}
