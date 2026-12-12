import type { BackendInput } from './schema.ts';
import { demoRunnerFiles } from './demo-requests.ts';
import type { PresetFile } from './presets.ts';

/**
 * The "Shop API demo" sample project (T17.J3): a small shop that uses every feature once, with realistic data, so a new
 * user can try each screen before building their own backend. The app's demo card links each part to its guide page.
 */
export const SHOP_DEMO_PRESET = 'shop-demo';

const CATEGORIES = [
  { slug: 'kitchen', name: 'Kitchen' },
  { slug: 'outdoors', name: 'Outdoors' },
  { slug: 'audio', name: 'Audio' },
  { slug: 'stationery', name: 'Stationery' },
] as const;

const PRODUCTS: readonly [title: string, category: (typeof CATEGORIES)[number]['slug'], price: number, stock: number][] = [
  ['Stoneware mug', 'kitchen', 14, 48],
  ['Pour-over coffee kit', 'kitchen', 39, 12],
  ['Cast iron skillet', 'kitchen', 45, 20],
  ['Bamboo cutting board', 'kitchen', 22, 35],
  ['Glass storage jars (set of 3)', 'kitchen', 27, 0],
  ['Chef knife', 'kitchen', 68, 9],
  ['Trail daypack', 'outdoors', 59, 15],
  ['Insulated water bottle', 'outdoors', 25, 60],
  ['Camping lantern', 'outdoors', 32, 18],
  ['Packable rain jacket', 'outdoors', 89, 7],
  ['Folding camp chair', 'outdoors', 41, 3],
  ['Wireless earbuds', 'audio', 79, 25],
  ['Bluetooth speaker', 'audio', 55, 30],
  ['Over-ear headphones', 'audio', 129, 11],
  ['Turntable', 'audio', 199, 4],
  ['Desk microphone', 'audio', 74, 0],
  ['Dot grid notebook', 'stationery', 12, 80],
  ['Fountain pen', 'stationery', 36, 22],
  ['Desk organizer', 'stationery', 19, 40],
  ['Weekly planner', 'stationery', 16, 55],
];

/** The seed rows of `products`, with a stable picture URL per product. */
export function demoProducts(): Record<string, unknown>[] {
  return PRODUCTS.map(([title, category, price, stock], index) => ({
    title,
    description: `${title}, from the demo shop's ${category} range.`,
    price,
    category,
    stock,
    rating: 3.5 + ((index * 7) % 15) / 10,
    thumbnail: `https://picsum.photos/seed/shop-demo-${String(index + 1)}/300/300`,
  }));
}

const CART_HANDLER = `// POST /cart/quote: the total of a cart, from the prices in the products collection.
// Send { "items": [ { "productId": 1, "quantity": 2 } ] }. A handler is trusted JavaScript that runs in a worker thread.
export default async function (ctx) {
  const items = Array.isArray(ctx.req.body?.items) ? ctx.req.body.items : [];
  const lines = [];
  for (const item of items) {
    const product = await ctx.db.get('products', item.productId);
    if (product === null) return { status: 404, body: { message: \`No product \${item.productId}.\` } };
    const quantity = Math.max(1, Number(item.quantity) || 1);
    lines.push({ productId: product.id, title: product.title, quantity, total: product.price * quantity });
  }
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  const shipping = subtotal === 0 || subtotal >= 100 ? 0 : 7;
  ctx.log.info('cart quote', { lines: lines.length, subtotal });
  return { lines, subtotal, shipping, total: subtotal + shipping, currency: 'USD' };
}
`;

const LIST_BODY_EMPTY = { products: [], total: 0, skip: 0, limit: 30 };

function definition(name: string): BackendInput {
  const products = { type: 'crud' as const, collection: 'products', tags: ['products'] };
  const orders = { type: 'crud' as const, collection: 'orders', tags: ['orders'], auth: 'bearer' as const };
  return {
    name,
    port: 8443,
    https: true,
    basePath: '/api/v1',
    auth: {
      // A demo shopper (public sample data, never a real credential).
      seedUsers: [{ username: 'sam', password: 'sampass', email: 'sam@shop.example', firstName: 'Sam', lastName: 'Rivera' }],
    },
    content: { locales: ['en', 'ar'], defaultLocale: 'en' },
    contentTypes: [
      {
        name: 'banner',
        label: 'Home banner',
        localized: true,
        fields: [
          { name: 'title', type: 'string', label: 'Title', required: true },
          { name: 'body', type: 'richText', label: 'Body (Markdown)' },
          { name: 'image', type: 'media', label: 'Image' },
        ],
        seed: [
          {
            slug: 'summer-sale',
            status: 'published',
            values: {
              en: { title: 'Summer sale', body: 'Up to **30% off** outdoor gear this week.' },
              ar: { title: 'تخفيضات الصيف', body: 'خصم يصل إلى **30%** على معدات التخييم هذا الأسبوع.' },
            },
          },
        ],
      },
    ],
    collections: [
      {
        name: 'categories',
        fields: [
          { name: 'slug', type: 'string', required: true },
          { name: 'name', type: 'string', required: true },
        ],
        seed: CATEGORIES.map((category) => ({ ...category })),
      },
      {
        name: 'products',
        fields: [
          { name: 'title', type: 'string', required: true },
          { name: 'description', type: 'string', default: '' },
          { name: 'price', type: 'number', required: true },
          { name: 'category', type: 'string', required: true },
          { name: 'stock', type: 'number', default: 0 },
          { name: 'rating', type: 'number', default: 0 },
          { name: 'thumbnail', type: 'string', default: '' },
        ],
        seed: 'products.json',
      },
      {
        name: 'orders',
        fields: [
          { name: 'productId', type: 'number', required: true },
          { name: 'quantity', type: 'number', default: 1 },
          { name: 'status', type: 'string', default: 'placed' },
        ],
        seed: [
          { productId: 2, quantity: 1, status: 'shipped' },
          { productId: 12, quantity: 2, status: 'placed' },
        ],
      },
    ],
    endpoints: [
      { id: 'auth.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login', summary: 'Sign in', tags: ['auth'] },
      { id: 'auth.refresh', type: 'auth', action: 'refresh', method: 'POST', path: '/auth/refresh', summary: 'Trade a refresh token for new tokens', tags: ['auth'] },
      { id: 'auth.me', type: 'auth', action: 'me', method: 'GET', path: '/auth/me', auth: 'bearer', summary: 'The signed-in shopper', tags: ['auth'] },
      { id: 'categories.list', type: 'crud', collection: 'categories', action: 'list', method: 'GET', path: '/categories', summary: 'List categories', tags: ['categories'] },
      {
        ...products,
        id: 'products.list',
        action: 'list',
        method: 'GET',
        path: '/products',
        summary: 'List products',
        // Pick one with the scenario switch in Mocks, or send `x-tempo-scenario`. Searching for "nothing" picks `empty`.
        scenarios: {
          empty: { when: [{ part: 'query', name: 'q', test: 'equals', value: 'nothing' }], body: LIST_BODY_EMPTY },
          unauthorized: { status: 401, body: { message: 'Your session ended. Sign in again.' } },
          'server-error': { status: 500, body: { message: 'Something went wrong on our side. Try again in a minute.' } },
          slow: { delayMs: 3000 },
        },
      },
      { ...products, id: 'products.search', action: 'list', method: 'GET', path: '/products/search', searchFields: ['title'], summary: 'Search products by title' },
      { ...products, id: 'products.get', action: 'get', method: 'GET', path: '/products/:id', summary: 'Get one product' },
      { ...products, id: 'products.create', action: 'create', method: 'POST', path: '/products', summary: 'Add a product' },
      { ...products, id: 'products.update', action: 'update', method: 'PATCH', path: '/products/:id', summary: 'Change a product' },
      { ...products, id: 'products.delete', action: 'delete', method: 'DELETE', path: '/products/:id', summary: 'Delete a product' },
      { ...orders, id: 'orders.list', action: 'list', method: 'GET', path: '/orders', summary: 'List orders (signed in)' },
      { ...orders, id: 'orders.create', action: 'create', method: 'POST', path: '/orders', summary: 'Place an order (signed in)' },
      { id: 'cart.quote', type: 'handler', method: 'POST', path: '/cart/quote', file: 'handlers/cart-quote.js', summary: 'The total of a cart (a handler example)', tags: ['cart'] },
      { id: 'media.upload', type: 'upload', method: 'POST', path: '/media/upload', summary: 'Upload a picture', tags: ['media'] },
      { id: 'media.download', type: 'download', method: 'GET', path: '/media/:id', summary: 'Download a picture', tags: ['media'] },
      {
        id: 'orders.stream',
        type: 'sse',
        method: 'GET',
        path: '/orders/stream',
        summary: 'Order updates as server-sent events',
        tags: ['realtime'],
        script: [{ event: 'ready', data: { message: 'Listening for order updates' } }],
        on: ['orders.*'],
      },
      {
        id: 'support.chat',
        type: 'websocket',
        method: 'GET',
        path: '/support/chat',
        summary: 'Support chat over WebSocket',
        tags: ['realtime'],
        behavior: 'rules',
        onConnect: { type: 'welcome', text: 'Hi! How can we help with your order?' },
        rules: [
          { match: { type: 'ping' }, reply: { type: 'pong' } },
          { match: { type: 'message' }, reply: { type: 'message', from: 'support', text: 'Thanks! Someone will reply shortly.' }, delayMs: 500 },
        ],
      },
      {
        id: 'graphql',
        type: 'graphql',
        method: 'POST',
        path: '/graphql',
        summary: 'GraphQL over the products and categories',
        tags: ['graphql'],
        schema: { source: 'collections', collections: ['products', 'categories'], sdl: 'extend type Query { storeName: String }' },
        resolvers: { 'Query.storeName': { static: 'Shop API demo' } },
      },
    ],
    // Off until it points at a server of yours. It would POST each new order there, signed.
    webhooks: [{ id: 'order-created', url: 'https://hooks.example.com/orders', events: ['orders.created'], enabled: false }],
    // Off: turn it on to send requests that match no endpoint to a real API.
    proxy: { target: 'https://dummyjson.com', enabled: false },
  };
}

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

export function shopDemo(name: string): { definition: BackendInput; files: PresetFile[] } {
  return {
    definition: definition(name),
    files: [
      { path: 'seed/products.json', text: json(demoProducts()) },
      { path: 'handlers/cart-quote.js', text: CART_HANDLER },
      ...demoRunnerFiles(),
    ],
  };
}
