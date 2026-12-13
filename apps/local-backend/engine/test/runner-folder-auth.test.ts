import { describe, expect, it } from 'vitest';

import { prepareSend, withFolderAuth, withFolderHeaders } from '../src/runner/send.ts';
import type { RunnerInherited } from '../src/shared/admin-api.ts';

const request = (headers: { name: string; value: string }[] = [], url = 'https://api.test/items') => ({ method: 'GET', url, headers });

describe('folder auth', () => {
  it('signs in a request that sets none of its own', () => {
    expect(withFolderAuth(request(), { kind: 'bearer', token: '{{token}}' }).headers).toEqual([{ name: 'Authorization', value: 'Bearer {{token}}' }]);
    expect(withFolderAuth(request(), { kind: 'basic', username: 'ada', password: 'pw' }).headers).toEqual([{ name: 'Authorization', value: `Basic ${Buffer.from('ada:pw').toString('base64')}` }]);
    expect(withFolderAuth(request(), { kind: 'apikey', name: 'X-Key', place: 'header', value: 'k' }).headers).toEqual([{ name: 'X-Key', value: 'k' }]);
    expect(withFolderAuth(request([], 'https://api.test/items?a=1#top'), { kind: 'apikey', name: 'api key', place: 'query', value: '{{key}}' }).url).toBe('https://api.test/items?a=1&api%20key={{key}}#top');
    expect(withFolderAuth(request(), { kind: 'apikey', name: 'key', place: 'query', value: 'k' }).url).toBe('https://api.test/items?key=k');
  });

  it('leaves a request that sets its own', () => {
    const own = request([{ name: 'authorization', value: 'Bearer mine' }]);
    expect(withFolderAuth(own, { kind: 'bearer', token: 'folder' })).toBe(own);
    const keyed = request([], 'https://api.test/items?key=mine');
    expect(withFolderAuth(keyed, { kind: 'apikey', name: 'key', place: 'query', value: 'folder' })).toBe(keyed);
  });

  it('puts folder variables under the environment and auth into a send that names its path', () => {
    const prepared = prepareSend(
      { request: request([], '{{baseUrl}}/carts/{{cartId}}?currency={{currency}}'), environment: 'Local', path: 'Shop/Cart/Get' },
      () => ({ baseUrl: 'https://api.test', currency: 'USD' }),
      (path): RunnerInherited => (path === 'Shop/Cart/Get' ? { variables: { cartId: 'crt_77', currency: 'EGP', token: 't0k' }, auth: { kind: 'bearer', token: '{{token}}' }, authFrom: 'Shop' } : { variables: {} }),
    );
    expect(prepared.request.url).toBe('https://api.test/carts/crt_77?currency=USD');
    expect(prepared.request.headers).toEqual([{ name: 'Authorization', value: 'Bearer t0k' }]);
    expect(prepared.written.headers).toEqual([{ name: 'Authorization', value: 'Bearer {{token}}' }]);
  });
});

describe('folder headers', () => {
  it('adds the headers a request doesn\'t set itself, after its own', () => {
    const own = request([{ name: 'accept', value: 'text/plain' }]);
    const folders = [
      { name: 'Accept', value: 'application/json', from: 'Shop' },
      { name: 'X-Tenant', value: '{{tenant}}', from: 'Shop/Cart' },
    ];
    expect(withFolderHeaders(own, folders).headers).toEqual([
      { name: 'accept', value: 'text/plain' },
      { name: 'X-Tenant', value: '{{tenant}}' },
    ]);
    expect(withFolderHeaders(own, undefined)).toBe(own);
    expect(withFolderHeaders(own, [{ name: 'ACCEPT', value: 'x', from: 'Shop' }])).toBe(own);
  });

  it('fills their variables in a send that names its path, before the folder auth', () => {
    const prepared = prepareSend({ request: request(), path: 'Shop/Cart/Get' }, undefined, (): RunnerInherited => ({
      variables: { tenant: 'acme', token: 't0k' },
      headers: [{ name: 'X-Tenant', value: '{{tenant}}', from: 'Shop' }],
      auth: { kind: 'bearer', token: '{{token}}' },
      authFrom: 'Shop',
    }));
    expect(prepared.request.headers).toEqual([
      { name: 'X-Tenant', value: 'acme' },
      { name: 'Authorization', value: 'Bearer t0k' },
    ]);
  });
});

