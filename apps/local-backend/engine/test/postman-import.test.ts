import { describe, expect, it } from 'vitest';

import { importAnyText } from '../src/import/detect.ts';
import { BackendSchema } from '../src/schema.ts';

import { fixture } from './import-helpers.ts';

type Api = ReturnType<typeof importAnyText>;
type Ep = Api['endpoints'][number];
const byId = (api: Api, id: string): Ep => {
  const found = api.endpoints.find((endpoint) => endpoint.id === id);
  if (found === undefined) throw new Error(`no endpoint ${id} in ${api.endpoints.map((endpoint) => endpoint.id).join(', ')}`);
  return found;
};

describe('T17.H5 importing a Postman collection', () => {
  const api = importAnyText(fixture('collections/shop.postman_collection.json'), 'shop.postman_collection.json');

  it('detects v2.1, names the backend after the collection and keeps the path a {{baseUrl}} variable holds', () => {
    expect(api.format).toBe('postman-2.1');
    expect(api.title).toBe('Shop API');
    expect(api.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`)).toEqual(['GET /api/v1/products', 'GET /api/v1/products/:id', 'POST /api/v1/orders', 'DELETE /api/v1/orders/:orderId']);
  });

  it('turns saved examples into scenarios, the first 2xx one answering by default, and folders into tags', () => {
    const one = byId(api, 'get.api.v1.products.:id');
    expect(one.summary).toBe('Get a product');
    expect(one.tags).toEqual(['Products']);
    expect(one.status).toBe(200);
    expect(one.body).toEqual({ id: 1, title: 'Mug' });
    expect(Object.keys(one.scenarios as object)).toEqual(['200 found', '404 notFound', '500 plainTextError']);
    expect((one.scenarios as Record<string, { status: number; body?: unknown }>)['404 notFound']).toMatchObject({ status: 404, body: { message: 'Product 9 not found' } });
    expect((one.scenarios as Record<string, { body?: unknown }>)['500 plainTextError']?.body).toBeUndefined();
    expect(one.request).toEqual({ params: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } });
  });

  it('reads enabled query parameters, collection auth and its "noauth" override, and {{var}} path segments', () => {
    const list = byId(api, 'get.api.v1.products');
    expect(list.request).toEqual({ query: { type: 'object', properties: { limit: { type: 'string' }, skip: { type: 'string' } } } });
    expect(list.auth).toBeUndefined();
    expect(byId(api, 'post.api.v1.orders').auth).toBe('bearer');
    const cancel = byId(api, 'delete.api.v1.orders.:orderId');
    expect(cancel.auth).toBeUndefined();
    expect(cancel.body).toEqual({});
  });

  it('says what it skipped: scripts, other sign-ins, HEAD requests, missing and non-JSON responses', () => {
    expect(api.warnings).toEqual(
      expect.arrayContaining([
        'Pre-request and test scripts are not run; they were skipped.',
        expect.stringContaining('apikey'),
        expect.stringContaining('method HEAD was skipped'),
        expect.stringContaining('1 endpoint has no saved response'),
        '1 response is not JSON; it was imported without a body.',
      ]),
    );
  });

  it('gives each endpoint a fingerprint and a valid definition', () => {
    for (const endpoint of api.endpoints) expect(endpoint.importedFrom).toMatch(/^[0-9a-f]{32}$/);
    expect(BackendSchema.safeParse({ name: 'shop', endpoints: api.endpoints }).success).toBe(true);
  });

  it('reads v2.0 collections whose request is only a URL', () => {
    const legacy = importAnyText(fixture('collections/legacy.postman_collection.json'), 'legacy.json');
    expect(legacy.format).toBe('postman-2.0');
    expect(legacy.endpoints.map((endpoint) => [endpoint.path, endpoint.body])).toEqual([['/ping', { pong: true }]]);
  });

  it('refuses a v1 collection and names the version to export', () => {
    expect(() => importAnyText(JSON.stringify({ id: 'x', name: 'Old', info: {}, requests: [] }), 'old.json')).toThrow(/v1.*v2\.1/);
  });
});
