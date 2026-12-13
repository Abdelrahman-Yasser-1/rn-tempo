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

describe('acting as an app user, through a send', () => {
  it('sends a fresh token for the user to this backend only', async () => {
    const { call } = await admin();
    const me = await call('POST', '/runner/send', {
      environment: 'Local',
      request: { method: 'GET', url: '{{baseUrl}}/api/auth/me', headers: [{ name: 'Authorization', value: 'Bearer {{$appUser:emilys}}' }] },
    });
    expect(me.status).toBe(200);
    const answer = me.json as unknown as RunnerResponse;
    expect(answer.status).toBe(200);
    expect((JSON.parse(answer.body) as { username: string }).username).toBe('emilys');
    const history = (await call('GET', '/runner/history')).json as unknown as { request: { headers: { value: string }[] } }[];
    expect(history[0]?.request.headers[0]?.value).toBe('Bearer {{$appUser:emilys}}');

    const nobody = await call('POST', '/runner/send', { environment: 'Local', request: { method: 'GET', url: '{{baseUrl}}/api/auth/me', headers: [{ name: 'Authorization', value: 'Bearer {{$appUser:nobody}}' }] } });
    expect(nobody.status).toBe(400);
    expect(nobody.json.detail).toBe('No app user "nobody".');

    const elsewhere = await call('POST', '/runner/send', { request: { method: 'GET', url: 'https://example.com/me', headers: [{ name: 'Authorization', value: 'Bearer {{$appUser:emilys}}' }] } });
    expect(elsewhere.status).toBe(400);
    expect(String(elsewhere.json.detail)).toContain('only goes to its own address');
  });
});

describe('OAuth2 against the backend\'s own provider, through the admin api', () => {
  it('signs in as an app user and keeps the tokens as Local\'s {{token}}', async () => {
    const { backend } = await serve({ ...shop, oauth: { enabled: true, provider: 'google', clients: [{ clientId: 'web', redirectUris: ['myapp://callback'] }] } } as BackendInput);
    const call = async (method: string, path: string, body?: unknown) => {
      const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
        method,
        headers: { authorization: `Bearer ${backend.admin.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, json: (await response.json()) as Record<string, unknown> };
    };
    const signed = await call('POST', '/runner/oauth2-token', { client: 'web', user: 'emilys' });
    expect(signed.status).toBe(200);
    expect(signed.json).toMatchObject({ saved: 'saved', scope: 'openid profile email', idTokenClaims: { aud: 'web' } });
    const listed = (await call('GET', '/runner/environments')).json as { environments: RunnerEnvironment[] };
    expect(listed.environments[0]?.variables.map((variable) => variable.name)).toEqual(['baseUrl', 'token', 'refreshToken']);
    const me = await call('POST', '/runner/send', { environment: 'Local', request: { method: 'GET', url: '{{baseUrl}}/api/auth/me', headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }] } });
    expect((JSON.parse((me.json as unknown as RunnerResponse).body) as { username: string }).username).toBe('emilys');
    expect((await call('POST', '/runner/oauth2-token', { client: 'nope', user: 'emilys' })).json.detail).toBe('No OAuth client "nope".');
    expect((await call('POST', '/runner/oauth2-token', { client: 'web', user: 'nobody' })).json.detail).toBe('No app user "nobody".');
  });

  it('says so when OAuth is off', async () => {
    const { call } = await admin();
    const off = await call('POST', '/runner/oauth2-token', { client: 'web', user: 'emilys' });
    expect(off.status).toBe(400);
    expect(String(off.json.detail)).toContain('OAuth is off');
  });
});
