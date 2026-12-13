import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { RunnerFiles } from '../src/runner/files.ts';
import { tokenActionOf, tokensOf } from '../src/runner/local-token.ts';
import { SecretStore } from '../src/secrets.ts';

const definition = {
  basePath: '/api',
  endpoints: [
    { id: 'post.login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' },
    { id: 'post.refresh', type: 'auth', action: 'refresh', method: 'POST', path: '/auth/refresh' },
    { id: 'post.logout', type: 'auth', action: 'logout', method: 'POST', path: '/auth/logout' },
    { id: 'get.me', type: 'auth', action: 'me', method: 'GET', path: '/auth/me' },
  ],
} as unknown as Parameters<typeof tokenActionOf>[0];

const answer = (body: unknown, status = 200) => ({ status, encoding: 'utf8' as const, body: typeof body === 'string' ? body : JSON.stringify(body), truncated: false });

describe('the token after login', () => {
  it('knows a send to this backend\'s login, refresh and logout', () => {
    const base = 'http://127.0.0.1:3000';
    expect(tokenActionOf(definition, { method: 'POST', url: `${base}/api/auth/login` }, base)).toBe('login');
    expect(tokenActionOf(definition, { method: 'post', url: 'http://localhost:3000/api/auth/login/' }, base)).toBe('login');
    expect(tokenActionOf(definition, { method: 'POST', url: `${base}/api/auth/refresh?x=1` }, base)).toBe('refresh');
    expect(tokenActionOf(definition, { method: 'POST', url: `${base}/api/auth/logout` }, base)).toBe('logout');
    expect(tokenActionOf(definition, { method: 'GET', url: `${base}/api/auth/me` }, base)).toBeUndefined();
    expect(tokenActionOf(definition, { method: 'GET', url: `${base}/api/auth/login` }, base)).toBeUndefined();
    expect(tokenActionOf(definition, { method: 'POST', url: `${base}/auth/login` }, base)).toBeUndefined();
    expect(tokenActionOf(definition, { method: 'POST', url: 'http://127.0.0.1:4000/api/auth/login' }, base)).toBeUndefined();
    expect(tokenActionOf(definition, { method: 'POST', url: 'https://shop.example/api/auth/login' }, base)).toBeUndefined();
    expect(tokenActionOf(definition, { method: 'POST', url: 'not a url' }, base)).toBeUndefined();
  });

  it('reads the token a sign-in answers with', () => {
    expect(tokensOf(answer({ id: 1, accessToken: 'a1', refreshToken: 'r1' }))).toEqual({ token: 'a1', refreshToken: 'r1' });
    expect(tokensOf(answer({ token: 't1' }))).toEqual({ token: 't1' });
    expect(tokensOf(answer({ accessToken: 'a1' }, 401))).toBeUndefined();
    expect(tokensOf(answer({ csrfToken: 'c' }))).toBeUndefined();
    expect(tokensOf(answer('not json'))).toBeUndefined();
    expect(tokensOf(answer(['a1']))).toBeUndefined();
    expect(tokensOf({ ...answer({ accessToken: 'a1' }), truncated: true })).toBeUndefined();
  });

  it('keeps it for Local as secrets outside the project, and forgets it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'runner-local-token-'));
    const dataDir = join(dir, '.data');
    mkdirSync(dataDir);
    const files = new RunnerFiles({ dir, dataDir, secrets: new SecretStore(dataDir), baseUrl: () => 'http://127.0.0.1:3000' });
    expect(files.values('Local')).toEqual({ baseUrl: 'http://127.0.0.1:3000' });
    files.setLocalTokens({ token: 'a1', refreshToken: 'r1' });
    expect(files.values('Local')).toEqual({ baseUrl: 'http://127.0.0.1:3000', token: 'a1', refreshToken: 'r1' });
    expect(files.environments().environments[0]).toEqual({
      name: 'Local',
      builtIn: true,
      variables: [
        { name: 'baseUrl', value: 'http://127.0.0.1:3000' },
        { name: 'token', secret: true, hasValue: true },
        { name: 'refreshToken', secret: true, hasValue: true },
      ],
    });
    expect(readFileSync(join(dataDir, 'secrets.json'), 'utf8')).toContain('a1');
    files.setLocalTokens({ token: 'a2' });
    expect(files.localTokens()).toEqual({ token: 'a2' });
    files.setLocalTokens(undefined);
    expect(files.values('Local')).toEqual({ baseUrl: 'http://127.0.0.1:3000' });
  });
});
