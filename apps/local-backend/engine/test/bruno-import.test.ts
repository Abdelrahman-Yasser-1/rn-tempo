import { describe, expect, it } from 'vitest';

import { importAnyText } from '../src/import/detect.ts';

import { fixture } from './import-helpers.ts';

describe('T17.H5 importing a Bruno collection', () => {
  const api = importAnyText(fixture('collections/shop.bruno.json'), 'bruno-collection.json');

  it('reads the JSON export: folders, the first environment base URL, enabled query parameters', () => {
    expect(api.format).toBe('bruno');
    expect(api.title).toBe('Shop (Bruno)');
    expect(api.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`)).toEqual(['GET /api/categories', 'PATCH /api/categories/:categoryId']);
    expect(api.endpoints[0]).toMatchObject({ tags: ['Catalog'], body: [{ id: 1, name: 'Kitchen' }, { id: 2, name: 'Garden' }] });
    expect(api.endpoints[0]?.request).toEqual({ query: { type: 'object', properties: { page: { type: 'string' } } } });
  });

  it('turns examples into scenarios, whether their body is text or JSON and their status a number or text', () => {
    const update = api.endpoints[1];
    expect(update?.auth).toBe('bearer');
    expect(update?.scenarios).toEqual({
      '200 updated': { status: 200, description: 'Updated', body: { id: 1, name: 'Home' } },
      '403 forbidden': { status: 403, description: 'Forbidden', body: { error: 'forbidden' } },
    });
    expect(api.warnings).toEqual([expect.stringContaining('1 GraphQL request was skipped')]);
  });

  it('asks for the JSON export instead of a single .bru file', () => {
    expect(() => importAnyText('meta {\n  name: Get user\n}\n', 'get-user.bru')).toThrow(/Export the whole collection as JSON/);
  });
});
