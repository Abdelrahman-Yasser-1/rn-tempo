import { describe, expect, it } from 'vitest';

import { importAnyText } from '../src/import/detect.ts';

import { fixture } from './import-helpers.ts';

describe('T17.H5 importing an Insomnia export', () => {
  it('reads a v4 export: groups as tags, inherited bearer auth, environment base URL, query parameters', () => {
    const api = importAnyText(fixture('collections/shop.insomnia-v4.json'), 'insomnia.json');
    expect(api.format).toBe('insomnia-4');
    expect(api.title).toBe('Shop workspace');
    expect(api.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`)).toEqual(['GET /v2/me', 'GET /v2/addresses/:addressId', 'GET /v2/search']);
    const [me, address, search] = api.endpoints;
    expect(me).toMatchObject({ summary: 'My profile', tags: ['Account'], auth: 'bearer', status: 200, body: {} });
    expect(me?.request).toEqual({ query: { type: 'object', properties: { fields: { type: 'string' } } } });
    expect(address?.auth).toBeUndefined();
    expect(search?.request).toEqual({ query: { type: 'object', properties: { q: { type: 'string' } } } });
    expect(api.warnings).toEqual(expect.arrayContaining([expect.stringContaining('"Signed" uses a template tag'), expect.stringContaining('WebSocket'), expect.stringContaining('3 endpoints have no saved response')]));
  });

  it('reads a v5 YAML collection with nested folders, :param paths and disabled parameters', () => {
    const api = importAnyText(fixture('collections/shop.insomnia-v5.yaml'), 'shop.insomnia-v5.yaml');
    expect(api.format).toBe('insomnia-5');
    expect(api.title).toBe('Shop collection');
    const [remove, cart, status] = api.endpoints;
    expect(remove).toMatchObject({ method: 'DELETE', path: '/cart/items/:itemId', tags: ['Cart'], auth: 'bearer' });
    expect(cart?.request).toEqual({ query: { type: 'object', properties: { currency: { type: 'string' } } } });
    expect(status).toMatchObject({ path: '/status', status: 200 });
    expect(status?.auth).toBeUndefined();
  });

  it('points a design document to its OpenAPI file', () => {
    expect(() => importAnyText('type: spec.insomnia.rest/5.0\nname: Design\n', 'design.yaml')).toThrow(/OpenAPI/);
  });
});
