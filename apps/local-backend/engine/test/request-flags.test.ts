import { afterEach, describe, expect, it } from 'vitest';

import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const nameRequired = { body: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } }, query: { type: 'object', properties: { page: { type: 'integer', minimum: 1 } } } };

const definition = (extra: Partial<BackendInput> = {}, own?: 'inherit' | 'log' | 'reject'): BackendInput => ({
  name: 'flags',
  endpoints: [{ id: 'echo', type: 'static', method: 'POST', path: '/echo', body: { ok: true }, request: { ...nameRequired, ...(own === undefined ? {} : { invalidRequests: own }) } }],
  ...extra,
});

const post = (url: string, body: string, query = ''): Promise<Response> => fetch(`${url}/echo${query}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

describe('T17.H4 requests that break the request schemas', () => {
  it('answers as usual by default and notes the wrong fields in the request log', async () => {
    const { url, backend } = await serve(definition());
    const bad = await post(url, JSON.stringify({ name: 5 }), '?page=0');
    expect(bad.status).toBe(200);
    expect(await bad.json()).toEqual({ ok: true });
    const fine = await post(url, JSON.stringify({ name: 'Ann' }));
    expect(fine.status).toBe(200);
    const [first, second] = backend.engine.requests.snapshot();
    expect(first?.requestIssues?.map((issue) => issue.path).sort()).toEqual(['body.name', 'query.page']);
    expect(first?.requestIssues?.every((issue) => issue.message !== '')).toBe(true);
    expect(second?.requestIssues).toBeUndefined();
  });

  it('notes a body that is not JSON instead of refusing it', async () => {
    const { url, backend } = await serve(definition());
    expect((await post(url, '{ not json')).status).toBe(200);
    expect(backend.engine.requests.snapshot()[0]?.requestIssues).toEqual([{ path: 'body', message: 'The request body is not valid JSON.' }]);
  });

  it('answers 400 with the wrong fields when the backend says reject, unless the endpoint says log', async () => {
    const strict = await serve(definition({ invalidRequests: 'reject' }));
    const refused = await post(strict.url, JSON.stringify({}));
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { errors: { path: string }[] }).errors.map((issue) => issue.path)).toEqual(['body.name']);
    expect(strict.backend.engine.requests.snapshot()[0]?.requestIssues).toBeUndefined();
    expect((await post(strict.url, '{ not json')).status).toBe(400);

    const inherits = await serve(definition({ invalidRequests: 'reject' }, 'inherit'));
    expect((await post(inherits.url, JSON.stringify({}))).status).toBe(400);

    const relaxed = await serve(definition({ invalidRequests: 'reject' }, 'log'));
    expect((await post(relaxed.url, JSON.stringify({}))).status).toBe(200);
    expect(relaxed.backend.engine.requests.snapshot()[0]?.requestIssues?.[0]?.path).toBe('body.name');
  });

  it('answers 400 when the endpoint says reject, whatever the backend says', async () => {
    const { url } = await serve(definition({ invalidRequests: 'log' }, 'reject'));
    expect((await post(url, JSON.stringify({ name: 1 }))).status).toBe(400);
  });
});
