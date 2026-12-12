import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { exportFromCli } from '../src/export/cli-export.ts';
import { buildPostmanCollection, checkBaseUrl, POSTMAN_SCHEMA_URL, postmanFileName } from '../src/export/postman.ts';
import { BackendSchema, type BackendInput } from '../src/schema.ts';
import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(stopAll);

type Kv = { key: string; value: string; disabled?: boolean };
interface Request {
  method: string;
  header: Kv[];
  url: { raw: string; host: string[]; path: string[]; query?: Kv[]; variable?: Kv[] };
  body?: { mode: string; raw?: string };
  auth: { type: string };
}
interface Saved {
  name: string;
  code: number;
  body: string;
  originalRequest: Request;
}
interface Item {
  name: string;
  request: Request;
  response: Saved[];
}
interface Collection {
  info: { name: string; schema: string };
  item: { name: string; item?: Item[] }[];
  variable: Kv[];
}

const SHOP: BackendInput = {
  name: 'shop',
  basePath: '/api',
  collections: [{ name: 'orders', fields: [{ name: 'title', type: 'string', required: true }, { name: 'total', type: 'number' }] }],
  endpoints: [
    { id: 'get.orders', type: 'crud', method: 'GET', path: '/orders', collection: 'orders', action: 'list', tags: ['orders'], summary: 'List orders' },
    { id: 'post.orders', type: 'crud', method: 'POST', path: '/orders', collection: 'orders', action: 'create', tags: ['orders'], aliases: ['/orders/add'] },
    {
      id: 'get.orders.:id.receipt',
      type: 'static',
      method: 'GET',
      path: '/orders/:id/receipt',
      tags: ['orders'],
      summary: 'Order receipt',
      auth: 'bearer',
      status: 200,
      body: { id: 1, paid: true },
      request: { query: { type: 'object', properties: { format: { type: 'string', default: 'pdf' } }, required: [] } },
      scenarios: {
        unpaid: { status: 200, body: { id: 1, paid: false } },
        gone: { status: 410, body: { message: 'Receipt deleted' }, headers: { 'x-reason': 'deleted' }, description: 'The receipt was deleted' },
      },
    },
    { id: 'get.health', type: 'static', method: 'GET', path: '/health', status: 200, body: { ok: true } },
  ],
};

const build = (input: BackendInput, baseUrl = 'http://localhost:8443/api'): Collection =>
  buildPostmanCollection(BackendSchema.parse(input), { baseUrl }) as unknown as Collection;
const items = (collection: Collection): Item[] => collection.item.flatMap((entry) => entry.item ?? [entry as unknown as Item]);
const find = (collection: Collection, method: string, raw: string): Item => {
  const item = items(collection).find((entry) => entry.request.method === method && entry.request.url.raw.split('?')[0] === raw);
  if (item === undefined) throw new Error(`no ${method} ${raw}`);
  return item;
};

describe('T17.H5 Postman collection export', () => {
  it('is a v2.1 collection with a folder per tag and the address in {{baseUrl}}', () => {
    const collection = build(SHOP);
    expect(collection.info).toMatchObject({ name: 'shop', schema: POSTMAN_SCHEMA_URL });
    expect(collection.item.map((entry) => entry.name)).toEqual(['orders', 'GET /health']);
    expect(collection.variable).toEqual([
      { key: 'baseUrl', value: 'http://localhost:8443/api', type: 'string' },
      { key: 'token', value: '', type: 'string' },
    ]);
  });

  it('makes one request per operation, without the aliases', () => {
    const collection = build(SHOP);
    expect(items(collection).map((item) => `${item.request.method} ${item.request.url.raw}`)).toEqual([
      'GET {{baseUrl}}/orders',
      'POST {{baseUrl}}/orders',
      'GET {{baseUrl}}/orders/:id/receipt',
      'GET {{baseUrl}}/health',
    ]);
  });

  it('writes path variables, optional query parameters (off) and bearer sign-in', () => {
    const receipt = find(build(SHOP), 'GET', '{{baseUrl}}/orders/:id/receipt');
    expect(receipt.name).toBe('Order receipt');
    expect(receipt.request.url.path).toEqual(['orders', ':id', 'receipt']);
    expect(receipt.request.url.variable).toEqual([{ key: 'id', value: '' }]);
    expect(receipt.request.url.query).toEqual([{ key: 'format', value: 'pdf', disabled: true }]);
    expect(receipt.request.auth).toEqual({ type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] });
    expect(find(build(SHOP), 'GET', '{{baseUrl}}/health').request.auth).toEqual({ type: 'noauth' });
  });

  it('gives a JSON body made from the schema, and an answer for an endpoint that has no example', () => {
    const create = find(build(SHOP), 'POST', '{{baseUrl}}/orders');
    expect(create.request.header).toContainEqual({ key: 'Content-Type', value: 'application/json' });
    expect(create.request.body?.mode).toBe('raw');
    expect(Object.keys(JSON.parse(create.request.body?.raw ?? '{}') as object)).toEqual(expect.arrayContaining(['title']));
    const created = create.response.find((saved) => saved.name === 'Normal answer');
    expect(created?.code).toBe(201);
    expect(JSON.parse(created?.body ?? '{}')).toHaveProperty('id');
  });

  it('saves the normal answer and each scenario, with the header that picks the scenario', () => {
    const receipt = find(build(SHOP), 'GET', '{{baseUrl}}/orders/:id/receipt');
    const byName = Object.fromEntries(receipt.response.map((saved) => [saved.name, saved]));
    expect(JSON.parse(byName['Normal answer']?.body ?? '')).toEqual({ id: 1, paid: true });
    expect(byName.unpaid?.code).toBe(200);
    expect(byName.gone).toMatchObject({ code: 410, header: [{ key: 'Content-Type', value: 'application/json' }, { key: 'x-reason', value: 'deleted' }] });
    expect(byName.gone?.originalRequest.header).toContainEqual({ key: 'x-tempo-scenario', value: 'gone' });
    expect(receipt.request.header).not.toContainEqual(expect.objectContaining({ key: 'x-tempo-scenario' }));
  });

  it('leaves out a 2xx scenario when the success wrapper would change its body, and keeps error scenarios', () => {
    const receipt = find(build({ ...SHOP, responses: { success: { data: '{{body}}' } } }), 'GET', '{{baseUrl}}/orders/:id/receipt');
    const names = receipt.response.map((saved) => saved.name);
    expect(names).not.toContain('unpaid');
    expect(names).toContain('gone');
    expect(JSON.parse(receipt.response.find((saved) => saved.name === 'Normal answer')?.body ?? '')).toEqual({ data: { id: 1, paid: true } });
  });

  it('sends the access key header on every request when the backend asks for one', () => {
    const collection = build({ ...SHOP, publicAccess: 'key' });
    expect(collection.variable.map((entry) => entry.key)).toContain('accessKey');
    for (const item of items(collection)) expect(item.request.header).toContainEqual({ key: 'x-tempo-access-key', value: '{{accessKey}}' });
  });

  it('is the same every time for the same definition', () => {
    expect(JSON.stringify(build(SHOP))).toBe(JSON.stringify(build(SHOP)));
  });

  it('names the file after the backend and checks a base URL', () => {
    expect(postmanFileName('My shop!')).toBe('My-shop.postman_collection.json');
    expect(postmanFileName('***')).toBe('backend.postman_collection.json');
    expect(checkBaseUrl('https://team.example.com/')).toBe('https://team.example.com');
    expect(checkBaseUrl('http://localhost:8443/api')).toBe('http://localhost:8443/api');
    expect(checkBaseUrl('ftp://example.com')).toBeUndefined();
    expect(checkBaseUrl('https://user:pw@example.com')).toBeUndefined();
    expect(checkBaseUrl('https://example.com/?x=1')).toBeUndefined();
    expect(checkBaseUrl('not a url')).toBeUndefined();
  });
});

describe('T17.H5 export from the admin API', () => {
  it('serves the collection as a download with the running address', async () => {
    const { backend } = await serve(SHOP);
    const admin = `http://127.0.0.1:${String(backend.admin.port)}/__admin`;
    const get = (path: string): Promise<Response> => fetch(`${admin}${path}`, { headers: { authorization: `Bearer ${backend.admin.token}` } });
    const answer = await get('/export/postman');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-disposition')).toBe('attachment; filename="shop.postman_collection.json"');
    const collection = (await answer.json()) as Collection;
    expect(collection.variable[0]).toEqual({ key: 'baseUrl', value: `http://127.0.0.1:${String(backend.port)}/api`, type: 'string' });
    expect((await get('/export/postman?origin=javascript:alert(1)')).status).toBe(400);
  });
});

describe('T17.H5 export from the command line', () => {
  const folder = (): string => {
    const dir = join(tempDir(), 'shop');
    mkdirSync(dir);
    writeFileSync(join(dir, 'backend.json'), JSON.stringify({ ...SHOP, port: 9001, https: false }));
    return dir;
  };

  it('writes a Postman collection pointed at the port serve uses, or at --base-url', () => {
    const dir = folder();
    const collection = JSON.parse(exportFromCli(dir, { to: 'postman' })) as Collection;
    expect(collection.variable[0]?.value).toBe('http://localhost:9001/api');
    const other = JSON.parse(exportFromCli(dir, { to: 'postman', baseUrl: 'https://staging.example.com/v2/' })) as Collection;
    expect(other.variable[0]?.value).toBe('https://staging.example.com/v2');
  });

  it('writes the OpenAPI document', () => {
    const doc = JSON.parse(exportFromCli(folder(), { to: 'openapi' })) as { openapi: string; paths: Record<string, unknown> };
    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths)).toContain('/orders/{id}/receipt');
  });

  it('refuses an unknown format, pointing at snapshot export for an archive, and a bad base URL', () => {
    const dir = folder();
    expect(() => exportFromCli(dir, { to: 'zip' })).toThrow(/snapshot export/);
    expect(() => exportFromCli(dir, { to: undefined })).toThrow(/--to openapi or postman/);
    expect(() => exportFromCli(dir, { to: 'postman', baseUrl: 'file:///etc' })).toThrow(/--base-url/);
  });
});
