import { describe, expect, it } from 'vitest';

import type { EndpointDef } from '../api/types';
import { curlFor, endpointUrl, linkedSpec, statFor, statusTone } from './routes';

describe('Mocks routes', () => {
  it('AC-D1-8: builds the address from the origin, the base path and the path', () => {
    expect(endpointUrl('https://localhost:8556', {}, '/products')).toBe('https://localhost:8556/products');
    expect(endpointUrl('https://localhost:8556/', { basePath: '/api/v1' }, '/')).toBe('https://localhost:8556/api/v1');
    expect(endpointUrl('http://localhost:1', {}, '/')).toBe('http://localhost:1/');
  });

  it('AC-D1-8: writes a cURL command with the method, sign-in, required headers and example body', () => {
    const get = { id: 'a', type: 'crud', method: 'GET', path: '/p', collection: 'p', action: 'list' } as EndpointDef;
    expect(curlFor(get, 'http://x/p')).toBe(`curl 'http://x/p'`);
    const post = {
      id: 'b',
      type: 'static',
      method: 'POST',
      path: '/o',
      auth: 'bearer',
      request: { headers: [{ name: 'X-Tenant', required: true, example: "acme's" }, { name: 'X-Optional' }], example: { a: 1 } },
    } as EndpointDef;
    expect(curlFor(post, 'http://x/o')).toBe(
      `curl -X POST 'http://x/o' -H 'Authorization: Bearer <token>' -H 'X-Tenant: acme'\\''s' -H 'Content-Type: application/json' --data '{"a":1}'`,
    );
  });

  it('AC-D1-8: names the newest OpenAPI or Swagger file and ignores other imports', () => {
    expect(linkedSpec({})).toBeNull();
    expect(linkedSpec({ imports: [{ source: 'a.har', format: 'har', importedAt: '', hash: '' }] })).toBeNull();
    expect(
      linkedSpec({
        imports: [
          { source: 'C:\\specs\\old.json', format: 'swagger-2.0', importedAt: '', hash: '' },
          { source: 'https://example.com/openapi.yaml', format: 'openapi-3.0', importedAt: '', hash: '' },
          { source: 'x.json', format: 'postman-2.1', importedAt: '', hash: '' },
        ],
      }),
    ).toBe('openapi.yaml');
  });

  it('AC-D1-8: reads hits and the last status, and colours a status by family', () => {
    expect(statFor(undefined, 'a')).toEqual({ hits: 0, last: null });
    expect(statFor([{ id: 'a', count: 2, errors: 0, p50: 1, p95: 1, lastStatus: 0 }], 'a')).toEqual({ hits: 2, last: 0 });
    expect([200, 302, 404, 500, 0].map(statusTone)).toEqual(['ok', 'ok', 'warn', 'bad', 'bad']);
  });
});
