import { afterEach, describe, expect, it } from 'vitest';

import type { RunnerBodySchema } from '../src/shared/admin-api.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const shop: BackendInput = {
  name: 'shop',
  basePath: '/api',
  auth: { seedUsers: [{ username: 'emilys', password: 'emilyspass' }] },
  endpoints: [{ id: 'post.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' }],
} as BackendInput;

describe('POST /runner/body-schema', () => {
  it('answers the body the login takes, with the request\'s variables filled in', async () => {
    const { backend } = await serve(shop);
    const call = async (body: unknown) => {
      const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/runner/body-schema`, {
        method: 'POST',
        headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: response.status, json: (await response.json()) as RunnerBodySchema };
    };
    const login = await call({ environment: 'Local', request: { method: 'POST', url: '{{baseUrl}}/api/auth/login', headers: [] } });
    expect(login.status).toBe(200);
    expect(login.json.endpoint).toBe('POST /api/auth/login');
    expect((login.json.schema as { required: string[] }).required).toEqual(['username', 'password']);
    expect((await call({ environment: 'Local', request: { method: 'POST', url: '{{nothing}}/api/auth/login', headers: [] } })).json).toEqual({});
    expect((await call({ request: { method: 'POST', url: 'https://example.com/api/auth/login', headers: [] } })).json).toEqual({});
    expect((await call({ request: 'no' })).status).toBe(400);
  });
});
