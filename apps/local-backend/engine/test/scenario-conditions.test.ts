import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { buildOpenApi } from '../src/openapi.ts';
import { DefinitionError, parseBackend, type BackendInput } from '../src/schema.ts';
import { setupTempoBackend, type TempoBackend } from '../src/test-kit/index.ts';

import { json, serve, stopAll, tempDir } from './helpers.ts';

const kits: TempoBackend[] = [];
const dirs: string[] = [];

afterEach(async () => {
  await stopAll();
  await Promise.all(kits.splice(0).map((kit) => kit.stop()));
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const definition: BackendInput = {
  name: 'conditions',
  endpoints: [
    {
      id: 'orders',
      type: 'static',
      method: 'POST',
      path: '/orders/:shop',
      status: 201,
      body: { ok: true },
      scenarios: {
        vip: { status: 202, body: { tier: 'vip' }, when: [{ part: 'header', name: 'X-Tier', test: 'equals', value: 'vip' }] },
        bigBasket: { status: 422, body: { tooMany: true }, when: [{ part: 'body', name: '$.items[2].sku', test: 'present' }] },
        noCoupon: { status: 409, body: { coupon: 'missing' }, when: [{ part: 'query', name: 'coupon', test: 'missing' }, { part: 'param', name: 'shop', test: 'equals', value: 'outlet' }] },
        search: { status: 200, body: { searched: true }, when: [{ part: 'query', name: 'q', test: 'contains', value: 'shoe' }] },
        code: { status: 400, body: { code: 'bad' }, when: [{ part: 'body', name: '$.code', test: 'matches', value: '^X-\\d{3}$' }] },
        maintenance: { status: 503, body: { maintenance: true } },
        slowVip: { delayMs: 250, when: [{ part: 'header', name: 'x-slow', test: 'present' }] },
      },
    },
  ],
};

async function post(url: string, path: string, body: unknown = {}, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
}

function issuesOf(input: unknown): string[] {
  try {
    parseBackend(input);
  } catch (error) {
    if (error instanceof DefinitionError) return error.issues.map((issue) => `${issue.path}: ${issue.message}`);
    throw error;
  }
  return [];
}

const withCondition = (condition: Record<string, unknown>): unknown => ({
  name: 'c',
  endpoints: [{ id: 'e', type: 'static', method: 'GET', path: '/e', scenarios: { s: { status: 500, when: [condition] } } }],
});

describe('scenario conditions', () => {
  it('AC-1: equals on a header, whatever the case of the header name', async () => {
    const { url } = await serve(definition);
    const response = await post(url, '/orders/main', {}, { 'x-tier': 'vip' });
    expect(response.status).toBe(202);
    expect(await json(response)).toEqual({ tier: 'vip' });
    expect((await post(url, '/orders/main', {}, { 'X-TIER': 'gold' })).status).toBe(201);
  });

  it('AC-2: present on a body JSON path, and a body that is not JSON matches nothing', async () => {
    const { url } = await serve(definition);
    expect((await post(url, '/orders/main', { items: [{ sku: 'a' }, { sku: 'b' }, { sku: 'c' }] })).status).toBe(422);
    expect((await post(url, '/orders/main', { items: [{ sku: 'a' }] })).status).toBe(201);
    const notJson = await fetch(`${url}/orders/main`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'items' });
    expect(notJson.status).toBe(201);
  });

  it('AC-3: missing on the query and equals on a path param, and every condition has to match', async () => {
    const { url } = await serve(definition);
    expect((await post(url, '/orders/outlet')).status).toBe(409);
    expect((await post(url, '/orders/outlet?coupon=SAVE')).status).toBe(201);
    expect((await post(url, '/orders/main')).status).toBe(201);
  });

  it('AC-4: contains on the query', async () => {
    const { url } = await serve(definition);
    expect(await json(await post(url, '/orders/main?q=red%20shoes'))).toEqual({ searched: true });
    expect((await post(url, '/orders/main?q=hats')).status).toBe(201);
  });

  it('AC-5: matches a regular expression on a body value', async () => {
    const { url } = await serve(definition);
    expect((await post(url, '/orders/main', { code: 'X-123' })).status).toBe(400);
    expect((await post(url, '/orders/main', { code: 'X-12' })).status).toBe(201);
  });

  it('AC-6: the first matching scenario in definition order wins', async () => {
    const { url } = await serve(definition);
    const response = await post(url, '/orders/outlet', { items: [{}, {}, { sku: 'c' }] }, { 'x-tier': 'vip' });
    expect(await json(response)).toEqual({ tier: 'vip' });
  });

  it('AC-7: a scenario without when, and the built-in ones, never match by themselves', async () => {
    const { url } = await serve(definition);
    const response = await post(url, '/orders/main');
    expect(response.status).toBe(201);
    expect(await json(response)).toEqual({ ok: true });
  });

  it('AC-8: the header wins over a forced scenario, and a forced scenario wins over conditions', async () => {
    const { url, backend } = await serve(definition);
    expect((await post(url, '/orders/main', {}, { 'x-tier': 'vip', 'x-tempo-scenario': 'maintenance' })).status).toBe(503);
    backend.engine.setScenario('orders', 'maintenance');
    expect((await post(url, '/orders/main', {}, { 'x-tier': 'vip' })).status).toBe(503);
    expect((await post(url, '/orders/main', {}, { 'x-tier': 'vip', 'x-tempo-scenario': 'search' })).status).toBe(200);
    backend.engine.clearScenario('orders');
    expect((await post(url, '/orders/main', {}, { 'x-tier': 'vip' })).status).toBe(202);
  });

  it('AC-9: the request log says how the scenario was chosen', async () => {
    const { url, backend } = await serve(definition);
    await post(url, '/orders/main', {}, { 'x-tempo-scenario': 'maintenance' });
    backend.engine.setScenario('orders', 'maintenance');
    await post(url, '/orders/main');
    backend.engine.clearScenario('orders');
    await post(url, '/orders/main', {}, { 'x-tier': 'vip' });
    await post(url, '/orders/main');
    const logged = backend.engine.requests.snapshot().map((entry) => [entry.scenario, entry.matchedBy]);
    expect(logged).toEqual([
      ['maintenance', 'header'],
      ['maintenance', 'forced'],
      ['vip', 'when'],
      [undefined, 'normal'],
    ]);
  });

  it('AC-10: a matched scenario keeps its delay', async () => {
    const { url } = await serve(definition);
    const started = Date.now();
    const response = await post(url, '/orders/main', {}, { 'x-slow': '1' });
    expect(Date.now() - started).toBeGreaterThanOrEqual(240);
    expect(await json(response)).toEqual({ ok: true });
  });

  it('AC-11: the test kit responds the same way as the server', async () => {
    const dir = tempDir();
    dirs.push(dir);
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(definition));
    const kit = setupTempoBackend({ source: dir, hooks: false });
    kits.push(kit);
    await kit.start();
    const response = await post(kit.url, '/orders/outlet');
    expect(response.status).toBe(409);
    expect(kit.requests().map((entry) => [entry.scenario, entry.matchedBy])).toEqual([['noCoupon', 'when']]);
  });

  it('AC-12: a definition from before conditions still responds the same', async () => {
    const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'jest-project', 'backend', 'backend.json'), 'utf8')) as BackendInput;
    expect(() => parseBackend(fixture)).not.toThrow();
    const { url, backend } = await serve({
      name: 'old',
      endpoints: [{ id: 'cfg', type: 'static', method: 'GET', path: '/cfg', body: { v: 1 }, scenarios: { down: { status: 503 } } }],
    });
    expect(await json(await fetch(`${url}/cfg`))).toEqual({ v: 1 });
    expect((await fetch(`${url}/cfg`, { headers: { 'x-tempo-scenario': 'down' } })).status).toBe(503);
    expect(backend.engine.requests.snapshot().map((entry) => entry.matchedBy)).toEqual(['normal', 'header']);
  });
});

describe('scenario conditions in backend.json', () => {
  it('AC-13: an invalid body JSON path is refused with a clear message', () => {
    expect(issuesOf(withCondition({ part: 'body', name: 'user.id', test: 'present' })).join('\n')).toContain('"user.id" is not a JSON path. Use a path like $.user.id');
  });

  it('AC-14: equals, contains and matches need a value, and a pattern has to be valid', () => {
    expect(issuesOf(withCondition({ part: 'query', name: 'q', test: 'equals' })).join('\n')).toContain('The "equals" test needs a value to compare with.');
    expect(issuesOf(withCondition({ part: 'query', name: 'q', test: 'matches', value: '(' })).join('\n')).toContain('"(" is not a valid regular expression.');
    expect(issuesOf(withCondition({ part: 'query', name: 'q', test: 'present' }))).toEqual([]);
  });

  it('AC-15: unknown parts and tests are refused, and when holds at most 20 conditions', () => {
    expect(issuesOf(withCondition({ part: 'cookie', name: 'a', test: 'present' }))).not.toEqual([]);
    expect(issuesOf(withCondition({ part: 'query', name: 'a', test: 'startsWith', value: 'x' }))).not.toEqual([]);
    const many = Array.from({ length: 21 }, (_, index) => ({ part: 'query', name: `q${index}`, test: 'present' }));
    expect(issuesOf({ name: 'c', endpoints: [{ id: 'e', type: 'static', method: 'GET', path: '/e', scenarios: { s: { when: many } } }] })).not.toEqual([]);
  });
});

describe('request headers and an example body', () => {
  const documented: BackendInput = {
    name: 'docs',
    endpoints: [
      {
        id: 'create',
        type: 'static',
        method: 'POST',
        path: '/things',
        request: {
          headers: [{ name: 'x-tenant', required: true, example: 'acme' }, { name: 'x-trace' }],
          example: { name: 'lamp' },
        },
        body: { id: 1 },
      },
    ],
  };

  it('AC-16: are described in backend.json, and required defaults to false', () => {
    const parsed = parseBackend(documented);
    const endpoint = parsed.endpoints[0]!;
    if (endpoint.type !== 'static') throw new Error('expected a static endpoint');
    expect(endpoint.request?.headers).toEqual([{ name: 'x-tenant', required: true, example: 'acme' }, { name: 'x-trace', required: false }]);
    expect(endpoint.request?.example).toEqual({ name: 'lamp' });
  });

  it('AC-17: become header parameters and a request example in the OpenAPI export', () => {
    const doc = buildOpenApi(parseBackend(documented)) as { paths: Record<string, Record<string, { parameters?: unknown[]; requestBody?: unknown }>> };
    const operation = doc.paths['/things']!.post!;
    expect(operation.parameters).toEqual(
      expect.arrayContaining([
        { name: 'x-tenant', in: 'header', required: true, schema: { type: 'string' }, example: 'acme' },
        { name: 'x-trace', in: 'header', required: false, schema: { type: 'string' } },
      ]),
    );
    expect(JSON.stringify(operation.requestBody)).toContain('"lamp"');
  });

  it('AC-18: with the default setting, a request without them still gets a response', async () => {
    const { url } = await serve(documented);
    expect((await fetch(`${url}/things`, { method: 'POST' })).status).toBe(200);
  });
});

describe('missing required headers', () => {
  const endpoint = (id: string, path: string, missingHeaders?: 'inherit' | 'log' | 'reject'): Record<string, unknown> => ({
    id,
    type: 'static',
    method: 'GET',
    path,
    request: { headers: [{ name: 'X-Tenant', required: true }, { name: 'x-trace' }], ...(missingHeaders === undefined ? {} : { missingHeaders }) },
    body: { ok: true },
  });
  const backendWith = (backendMode: 'log' | 'reject' | undefined, ...endpoints: Record<string, unknown>[]): BackendInput =>
    ({ name: 'headers', ...(backendMode === undefined ? {} : { missingHeaders: backendMode }), endpoints }) as BackendInput;

  it('AC-19: log is the default: the response is as usual and the log names the missing header', async () => {
    const { url, backend } = await serve(backendWith(undefined, endpoint('a', '/a')));
    expect((await fetch(`${url}/a`)).status).toBe(200);
    expect((await fetch(`${url}/a`, { headers: { 'x-tenant': 'acme' } })).status).toBe(200);
    expect(backend.engine.requests.snapshot().map((entry) => entry.missingHeaders)).toEqual([['X-Tenant'], undefined]);
  });

  it('AC-20: reject on the backend responds 400 with the header names, for every endpoint without its own setting', async () => {
    const { url, backend } = await serve(backendWith('reject', endpoint('a', '/a'), endpoint('b', '/b', 'inherit')));
    const refused = await fetch(`${url}/a`);
    expect(refused.status).toBe(400);
    expect(await json(refused)).toMatchObject({ detail: 'headers.X-Tenant: This header is required.', errors: [{ path: 'headers.X-Tenant', message: 'This header is required.' }] });
    expect((await fetch(`${url}/b`)).status).toBe(400);
    expect((await fetch(`${url}/a`, { headers: { 'X-TENANT': 'acme' } })).status).toBe(200);
    expect(backend.engine.requests.snapshot()[0]?.missingHeaders).toEqual(['X-Tenant']);
  });

  it('AC-21: an endpoint setting wins over the backend setting, both ways', async () => {
    const { url } = await serve(backendWith('reject', endpoint('a', '/a', 'log')));
    expect((await fetch(`${url}/a`)).status).toBe(200);
    const second = await serve(backendWith('log', endpoint('b', '/b', 'reject')));
    expect((await fetch(`${second.url}/b`)).status).toBe(400);
  });

  it('AC-22: a header that is not required is never refused', async () => {
    const { url } = await serve(backendWith('reject', endpoint('a', '/a')));
    expect((await fetch(`${url}/a`, { headers: { 'x-tenant': 'acme' } })).status).toBe(200);
  });

  it('AC-23: an unknown setting is refused when the definition loads', () => {
    expect(issuesOf({ name: 'x', missingHeaders: 'warn' }).join('\n')).toContain('missingHeaders');
    expect(issuesOf(backendWith(undefined, endpoint('a', '/a', 'refuse' as 'log'))).join('\n')).toContain('missingHeaders');
  });
});

describe('strict patterns', () => {
  const matches = (value: string): string[] => issuesOf(withCondition({ part: 'query', name: 'q', test: 'matches', value }));

  it('AC-24: plain patterns load', () => {
    for (const value of ['^X-\\d{3}$', '^[a-z]+@example\\.com$', '^(?:foo|bar)$', '^(?<id>\\d{4})-\\d{2}$', '\\p{L}+', '^(ab){2}$']) expect(matches(value)).toEqual([]);
  });

  it('AC-25: a repeated group that repeats or has alternatives inside is refused', () => {
    for (const value of ['(a+)+$', '(a*)*', '(a|aa)+', '(?:x\\d+){2,}', '((ab)*c)+']) {
      expect(matches(value).join('\n')).toContain('repeats a group that repeats or has alternatives inside');
    }
  });

  it('AC-26: back-references and lookarounds are refused', () => {
    expect(matches('(a)\\1').join('\n')).toContain('back-reference');
    expect(matches('(?<x>a)\\k<x>').join('\n')).toContain('back-reference');
    for (const value of ['a(?=b)', 'a(?!b)', '(?<=a)b', '(?<!a)b']) expect(matches(value).join('\n')).toContain('lookahead or a lookbehind');
  });

  it('AC-27: more than two unbounded repeats, or more than 200 characters, is refused', () => {
    expect(matches('\\d+\\d+')).toEqual([]);
    expect(matches('a*b+c*').join('\n')).toContain('more than 2 unbounded repeats');
    expect(matches('a'.repeat(201)).join('\n')).toContain('at most 200 characters');
    expect(matches('a'.repeat(200))).toEqual([]);
  });

  it('AC-28: characters inside a class or after a backslash are not read as groups or repeats', () => {
    expect(matches('^[(+*)]+$')).toEqual([]);
    expect(matches('^\\(\\d\\+\\)+$')).toEqual([]);
  });
});
