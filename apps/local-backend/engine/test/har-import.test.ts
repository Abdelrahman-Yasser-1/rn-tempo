import { describe, expect, it } from 'vitest';

import { importAnyText } from '../src/import/detect.ts';
import { stableJson } from '../src/import/openapi.ts';

import { fixture } from './import-helpers.ts';

describe('T17.H5 importing recorded traffic (HAR)', () => {
  const api = importAnyText(fixture('collections/traffic.har'), 'traffic.har');

  it('keeps JSON requests only, and folds id segments into one endpoint per route', () => {
    expect(api.format).toBe('har');
    expect(api.title).toBeUndefined();
    expect(api.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`)).toEqual(['GET /v1/users/:id', 'GET /v1/users', 'POST /v1/users', 'DELETE /v1/users/:id', 'GET /v1/config']);
  });

  it('makes one scenario per status, the first 2xx answer by default, and decodes base64 bodies', () => {
    const user = api.endpoints[0];
    expect(user).toMatchObject({ status: 200, body: { id: 1, name: 'Ada' }, auth: 'bearer' });
    expect(Object.keys(user?.scenarios as object)).toEqual(['200', '404']);
    expect(api.endpoints[1]).toMatchObject({ body: { users: [], page: 2 } });
    expect(api.endpoints[1]?.request).toEqual({ query: { type: 'object', properties: { page: { type: 'string' }, size: { type: 'string' } } } });
    expect(api.endpoints[3]).toMatchObject({ status: 204 });
    expect(api.endpoints[3]?.body).toBeUndefined();
  });

  it('never keeps request headers, cookies or response headers, which can hold sign-in data', () => {
    const stored = stableJson(api.endpoints);
    expect(stored).not.toContain('recorded-session-value');
    expect(stored).not.toContain('recorded-bearer-value');
    expect(stored).not.toContain('recorded-cookie-value');
  });

  it('says what it left out and that it guessed parameters', () => {
    expect(api.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining('3 requests were left out'),
        expect.stringContaining('2 hosts (api.example.com, metrics.example.com)'),
        expect.stringContaining('became parameters'),
        expect.stringContaining('method OPTIONS was skipped'),
      ]),
    );
  });

  it('refuses a recording with no JSON answers', () => {
    const pages = { log: { version: '1.2', entries: [{ request: { method: 'GET', url: 'https://x.example/' }, response: { status: 200, content: { mimeType: 'text/html', text: '<p>' } } }] } };
    expect(() => importAnyText(JSON.stringify(pages), 'pages.har')).toThrow(/no requests that answered JSON/);
  });
});
