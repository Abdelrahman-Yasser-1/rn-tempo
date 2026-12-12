import { describe, expect, it } from 'vitest';

import { importAnyText } from '../src/import/detect.ts';

import { fixture } from './import-helpers.ts';

describe('T17.H5 importing a Mockoon environment', () => {
  const api = importAnyText(fixture('collections/shop.mockoon.json'), 'shop.json');

  it('detects the file, takes the endpoint prefix as the base path and imports only HTTP routes with a usable method', () => {
    expect(api.format).toBe('mockoon');
    expect(api.title).toBe('Shop mock');
    expect(api.basePath).toBe('/api');
    expect(api.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`)).toEqual(['GET /users/:id', 'POST /auth/login', 'GET /avatar']);
  });

  it('answers with the default response, keeps every response as a scenario with its headers and latency', () => {
    const user = api.endpoints[0];
    expect(user).toMatchObject({ id: 'get.users.:id', summary: 'One user', tags: ['Users'], status: 200, body: { id: 1, name: 'Ada' }, headers: { 'X-Request-Id': 'abc-123' } });
    expect(user?.scenarios).toEqual({
      '200 ada': { status: 200, description: 'Ada', body: { id: 1, name: 'Ada' }, headers: { 'X-Request-Id': 'abc-123' }, delayMs: 250 },
      '404 missingUser': { status: 404, description: 'Missing user', body: { error: 'No such user' } },
    });
  });

  it('leaves out file bodies and warns about rules, templates, CRUD routes and the ALL method', () => {
    expect(api.endpoints[2]?.body).toBeUndefined();
    expect(api.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining('CRUD or WebSocket route was skipped'),
        expect.stringContaining('Response rules are not imported'),
        expect.stringContaining('Mockoon templates'),
        'Responses that send a file or a data bucket were imported without a body.',
        expect.stringContaining('method ALL was skipped'),
      ]),
    );
  });
});
