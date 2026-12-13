import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { RunnerEnvironment, RunnerResponse } from '../src/shared/admin-api.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const shop: BackendInput = {
  name: 'shop',
  basePath: '/api',
  auth: { seedUsers: [{ username: 'emilys', password: 'emilyspass' }] },
  endpoints: [
    { id: 'post.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' },
    { id: 'post.logout', type: 'auth', action: 'logout', method: 'POST', path: '/auth/logout', auth: 'bearer' },
    { id: 'get.me', type: 'auth', action: 'me', method: 'GET', path: '/auth/me', auth: 'bearer' },
  ],
} as BackendInput;

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: Record<string, unknown> }>;

async function admin(): Promise<{ call: Call; dir: string }> {
  const { backend, dir } = await serve(shop);
  const call: Call = async (method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
      method,
      headers: { authorization: `Bearer ${backend.admin.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: (await response.json()) as Record<string, unknown> };
  };
  return { call, dir };
}

const send = (call: Call, method: string, path: string, extra: Record<string, unknown> = {}) =>
  call('POST', '/runner/send', { environment: 'Local', request: { method, url: `{{baseUrl}}/api${path}`, headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }], ...extra } });

describe('the token after login, through a send', () => {
  it('keeps a login\'s token as Local\'s {{token}}, uses it, and forgets it at logout', async () => {
    const { call, dir } = await admin();
    const login = await call('POST', '/runner/send', {
      environment: 'Local',
      request: { method: 'POST', url: '{{baseUrl}}/api/auth/login', headers: [], body: { kind: 'json', text: '{"username":"emilys","password":"emilyspass"}' } },
    });
    expect(login.status).toBe(200);
    expect((login.json as unknown as RunnerResponse).localToken).toBe('saved');
    const listed = (await call('GET', '/runner/environments')).json as { environments: RunnerEnvironment[] };
    expect(listed.environments[0]?.variables.map((variable) => variable.name)).toEqual(['baseUrl', 'token', 'refreshToken']);
    expect(JSON.stringify(listed)).not.toContain((JSON.parse((login.json as unknown as RunnerResponse).body) as { accessToken: string }).accessToken);
    expect(readFileSync(join(dir, '.data', 'secrets.json'), 'utf8')).toContain('"Local"');

    const me = await send(call, 'GET', '/auth/me');
    expect((me.json as unknown as RunnerResponse).status).toBe(200);
    expect((me.json as unknown as RunnerResponse).localToken).toBeUndefined();

    const logout = await send(call, 'POST', '/auth/logout');
    expect((logout.json as unknown as RunnerResponse).localToken).toBe('cleared');
    const after = (await call('GET', '/runner/environments')).json as { environments: RunnerEnvironment[] };
    expect(after.environments[0]?.variables.map((variable) => variable.name)).toEqual(['baseUrl']);
    expect((await call('DELETE', '/runner/local-token')).json).toEqual({ removed: false });
  });

  it('keeps nothing from a failed login', async () => {
    const { call } = await admin();
    const login = await call('POST', '/runner/send', {
      environment: 'Local',
      request: { method: 'POST', url: '{{baseUrl}}/api/auth/login', headers: [], body: { kind: 'json', text: '{"username":"emilys","password":"wrong"}' } },
    });
    expect((login.json as unknown as RunnerResponse).status).toBeGreaterThanOrEqual(400);
    expect((login.json as unknown as RunnerResponse).localToken).toBeUndefined();
  });
});

describe('values set on this machine, through the admin api', () => {
  it('sends Local\'s requests to the address set here', async () => {
    const { call } = await admin();
    const environments = (await call('GET', '/runner/environments')).json as { environments: RunnerEnvironment[] };
    const realBase = environments.environments[0]?.variables[0]?.value ?? '';
    const saved = await call('PUT', '/runner/environments/Local/overrides', { overrides: { baseUrl: 'http://127.0.0.1:9/nowhere' } });
    expect(saved.status).toBe(200);
    expect((saved.json as unknown as RunnerEnvironment).variables[0]).toEqual({ name: 'baseUrl', value: realBase, override: 'http://127.0.0.1:9/nowhere' });
    const missed = await call('POST', '/runner/send', { environment: 'Local', request: { method: 'GET', url: '{{baseUrl}}/api/auth/me', headers: [] } });
    expect(missed.status).not.toBe(200);
    const cleared = await call('PUT', '/runner/environments/Local/overrides', { overrides: { baseUrl: '' } });
    expect((cleared.json as unknown as RunnerEnvironment).variables[0]).toEqual({ name: 'baseUrl', value: realBase });
    expect((await call('PUT', '/runner/environments/Local/overrides', { overrides: { nope: 'x' } })).status).toBe(400);
  });
});
