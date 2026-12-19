import { afterEach, describe, expect, it } from 'vitest';

import { buildOpenApi } from '../src/openapi.ts';
import { parseBackend, type BackendInput } from '../src/schema.ts';

import { json, serve, stopAll } from './helpers.ts';

afterEach(stopAll);

const definition: BackendInput = {
  name: 'builtins',
  auth: { otpCode: '246810', seedUsers: [{ username: 'emilys', password: 'emilyspass', email: 'emily@example.com' }] },
  collections: [{ name: 'notes', fields: [{ name: 'text', type: 'string' }] }],
  endpoints: [
    { id: 'login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' },
    { id: 'refresh', type: 'auth', action: 'refresh', method: 'POST', path: '/auth/refresh' },
    { id: 'me', type: 'auth', action: 'me', method: 'GET', path: '/auth/me', auth: 'bearer' },
    { id: 'register', type: 'auth', action: 'register', method: 'POST', path: '/auth/register' },
    { id: 'forgot', type: 'auth', action: 'forgotPassword', method: 'POST', path: '/auth/forgot-password' },
    { id: 'otpVerify', type: 'auth', action: 'otpVerify', method: 'POST', path: '/auth/otp/verify' },
    { id: 'otpResend', type: 'auth', action: 'otpResend', method: 'POST', path: '/auth/otp/resend' },
    { id: 'usersAdd', type: 'users', action: 'add', method: 'POST', path: '/users/add' },
    { id: 'notesList', type: 'crud', collection: 'notes', action: 'list', method: 'GET', path: '/notes' },
    { id: 'static', type: 'static', method: 'POST', path: '/echo', body: { ok: true }, request: { body: { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] }, bodyRequired: true, example: { a: 'x' } } },
  ],
};

async function rules(backend: { admin: { port: number; token: string } }, id: string): Promise<Record<string, unknown>> {
  return json(await fetch(`http://127.0.0.1:${backend.admin.port}/__admin/endpoints/${encodeURIComponent(id)}/request`, { headers: { authorization: `Bearer ${backend.admin.token}` } }));
}

describe('AC-M8: body schemas and examples for built-in endpoints', () => {
  it('AC-M8: POST /auth/login lists username and password as required, and sending the example gets 200', async () => {
    const { backend, url } = await serve(definition);
    const found = await rules(backend, 'login');
    expect(found.source).toBe('builtin');
    expect((found.body as { required: string[] }).required).toEqual(['username', 'password']);
    expect(found.bodyRequired).toBe(true);
    expect(found.example).toEqual({ username: 'emilys', password: 'emilyspass' });
    const sent = await fetch(`${url}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(found.example) });
    expect(sent.status).toBe(200);
    expect(await json(sent)).toMatchObject({ username: 'emilys' });
    const empty = await fetch(`${url}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(empty.status).toBe(400);
  });

  it('AC-M8: /__docs (OpenAPI) shows the same required fields, with placeholders for the password and OTP code', async () => {
    const { url } = await serve(definition);
    const raw = await (await fetch(`${url}/__docs/openapi.json`)).text();
    expect(raw).not.toContain('emilyspass');
    expect(raw).not.toContain('246810');
    const document = JSON.parse(raw) as { paths: Record<string, Record<string, { requestBody?: { required: boolean; content: Record<string, { schema: { required: string[] }; example: unknown }> } }>> };
    const media = document.paths['/auth/login']?.post?.requestBody?.content['application/json'];
    expect(media?.schema.required).toEqual(['username', 'password']);
    expect(media?.example).toEqual({ username: 'emilys', password: '<password>' });
  });

  it('AC-M8: every body-taking built-in has rules, and its example is accepted', async () => {
    const { backend, url } = await serve(definition);
    const cases: [string, string, number][] = [
      ['register', '/auth/register', 201],
      ['forgot', '/auth/forgot-password', 200],
      ['otpVerify', '/auth/otp/verify', 200],
      ['otpResend', '/auth/otp/resend', 200],
      ['usersAdd', '/users/add', 201],
    ];
    for (const [id, path, status] of cases) {
      const found = await rules(backend, id);
      expect(found.source, id).toBe('builtin');
      expect(found.body, id).toMatchObject({ type: 'object' });
      const sent = await fetch(`${url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(found.example) });
      expect(sent.status, id).toBe(status);
    }
    expect((await rules(backend, 'otpVerify')).example).toEqual({ target: 'emily@example.com', code: '246810' });
    expect((await rules(backend, 'refresh')).bodyRequired).toBe(true);
  });

  it('AC-M8: a route without a body says none, a static route keeps its own rules, an unknown id is 404', async () => {
    const { backend } = await serve(definition);
    expect(await rules(backend, 'me')).toEqual({ source: 'none' });
    expect(await rules(backend, 'notesList')).toEqual({ source: 'none' });
    expect(await rules(backend, 'static')).toMatchObject({ source: 'definition', bodyRequired: true, example: { a: 'x' } });
    const missing = await fetch(`http://127.0.0.1:${backend.admin.port}/__admin/endpoints/nope/request`, { headers: { authorization: `Bearer ${backend.admin.token}` } });
    expect(missing.status).toBe(404);
  });

  it('AC-M8: a backend without seed users shows a made-up login', () => {
    const document = buildOpenApi(parseBackend({ name: 'x', endpoints: [{ id: 'login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' }] })) as { paths: Record<string, { post: { requestBody: { content: Record<string, { example: unknown }> } } }> };
    expect(document.paths['/auth/login']?.post.requestBody.content['application/json']?.example).toEqual({ username: 'username', password: '<password>' });
  });
});
