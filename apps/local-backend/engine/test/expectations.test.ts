import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { parseExpectations } from '../src/expectations.ts';
import { crudEndpoints } from '../src/folder.ts';
import type { BackendInput } from '../src/schema.ts';
import type { ExpectationReport } from '../src/shared/admin-api.ts';
import { bodyMismatch, checkExpectation, checkExpectations, pathMatches, type CheckableRequest } from '../src/shared/expectations.ts';
import { setupTempoBackend, type TempoBackend } from '../src/test-kit/index.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

const CLI = resolve(import.meta.dirname, '../src/cli.ts');
const FIXTURE = join(import.meta.dirname, 'fixtures', 'jest-project', 'backend');
const kits: TempoBackend[] = [];

afterEach(async () => {
  await Promise.all(kits.splice(0).map((backend) => backend.stop()));
  await stopAll();
});

let nextId = 1;
const request = (method: string, url: string, body?: unknown, at = '2026-12-12T09:00:00.000Z'): CheckableRequest => ({ id: nextId++, at, method, url, req: { body } });

describe('request checks: matching', () => {
  it('matches paths with :name segments, a final * and an ignored trailing slash', () => {
    expect(pathMatches('/products/:id', '/products/7')).toBe(true);
    expect(pathMatches('/products/:id', '/products/7/')).toBe(true);
    expect(pathMatches('/products/:id', '/products')).toBe(false);
    expect(pathMatches('/products/:id', '/products/7/reviews')).toBe(false);
    expect(pathMatches('/files/*', '/files/a/b.png')).toBe(true);
    expect(pathMatches('/files/*', '/files')).toBe(false);
    expect(pathMatches('/search/caf%C3%A9', '/search/café')).toBe(true);
    expect(pathMatches('/', '/')).toBe(true);
  });

  it('matches part of a body: listed keys only, lists item by item', () => {
    const actual = { order: { items: [{ sku: 'a', quantity: 2 }], note: 'ring twice' }, total: 10 };
    expect(bodyMismatch({ order: { items: [{ sku: 'a' }] } }, actual)).toBeUndefined();
    expect(bodyMismatch({ order: { items: [{ quantity: 3 }] } }, actual)).toBe('body.order.items[0].quantity was 2, expected 3');
    expect(bodyMismatch({ order: { items: [] } }, actual)).toBe('body.order.items had 1 items, expected 0');
    expect(bodyMismatch({ coupon: 'X' }, actual)).toBe('body.coupon was missing');
    expect(bodyMismatch({ total: 10 }, undefined)).toBe('body was undefined, expected an object');
  });

  it('counts matches against exact, minimum and maximum counts', () => {
    const log = [request('GET', '/feed'), request('GET', '/feed?page=2'), request('POST', '/feed')];
    expect(checkExpectation(log, { method: 'GET', path: '/feed' })).toMatchObject({ ok: true, found: 2 });
    expect(checkExpectation(log, { method: 'get', path: '/feed', count: 2 }).ok).toBe(true);
    expect(checkExpectation(log, { method: 'GET', path: '/feed', count: 1 })).toMatchObject({ ok: false, expected: 'GET /feed, exactly once' });
    expect(checkExpectation(log, { path: '/feed', count: { max: 2 } })).toMatchObject({ ok: false, found: 3, expected: 'any method /feed, at most twice' });
    expect(checkExpectation(log, { path: '/feed', count: { min: 1, max: 3 } }).expected).toBe('any method /feed, from 1 to 3 times');
    expect(checkExpectation(log, { method: 'DELETE', path: '/feed', count: 0 })).toMatchObject({ ok: true, expected: 'DELETE /feed, never' });
    expect(checkExpectation(log, { method: 'GET', path: '/feed', query: { page: '2' } })).toMatchObject({ ok: true, found: 1 });
  });

  it('keeps to the time window', () => {
    const log = [request('POST', '/sync', undefined, '2026-12-12T08:59:59.000Z'), request('POST', '/sync', undefined, '2026-12-12T09:00:00.000Z'), request('POST', '/sync', undefined, '2026-12-12T09:05:00.000Z')];
    const result = checkExpectation(log, { method: 'POST', path: '/sync', since: '2026-12-12T09:00:00Z', until: '2026-12-12T09:05:00Z' });
    expect(result.found).toBe(1);
    expect(result.requestIds).toEqual([log[1]?.id]);
  });

  it('explains a failure with the closest misses on the same path, newest first', () => {
    const log = [request('GET', '/orders'), request('POST', '/orders', { quantity: 1 }), request('POST', '/orders?draft=1', { quantity: 2 }), request('POST', '/carts', { quantity: 2 })];
    const result = checkExpectation(log, { method: 'POST', path: '/orders', query: { draft: '0' }, body: { quantity: 2 } });
    expect(result.ok).toBe(false);
    expect(result.nearMisses.map((miss) => miss.reason)).toEqual(['query draft was "1", expected "0"', 'query draft was missing', 'method was GET']);
    expect(result.message).toBe(`Expected POST /orders with draft=0 with a body matching {"quantity":2}, at least once, but none matched (closest: request ${String(log[2]?.id)}, query draft was "1", expected "0").`);
  });

  it('does not compare a body that was too large to keep', () => {
    const big: CheckableRequest = { id: 99, at: '2026-12-12T09:00:00.000Z', method: 'POST', url: '/upload', req: { body: '{"a":', truncated: true } };
    expect(checkExpectation([big], { path: '/upload', body: { a: 1 } }).nearMisses[0]?.reason).toBe('body was too large to compare');
  });

  it('reports every expectation, ok only when all are', () => {
    const report = checkExpectations([request('GET', '/me')], [{ path: '/me' }, { name: 'logged out', method: 'POST', path: '/auth/logout' }]);
    expect(report.ok).toBe(false);
    expect(report.results.map((result) => [result.name, result.ok])).toEqual([
      ['* /me', true],
      ['logged out', false],
    ]);
  });

  it('rejects expectations it cannot read, naming the field', () => {
    expect(parseExpectations([{ path: 'products' }])).toEqual({ ok: false, problems: ['0.path: A path starts with /.'] });
    expect(parseExpectations([{ path: '/a', count: { min: 3, max: 1 } }])).toMatchObject({ ok: false, problems: ['0.count: count.min is more than count.max.'] });
    expect(parseExpectations([{ path: '/a', since: '2026-12-12T10:00:00Z', until: '2026-12-12T09:00:00Z' }])).toMatchObject({ ok: false, problems: ['0: since is not before until.'] });
    expect(parseExpectations([{ path: '/a', methd: 'GET' }]).ok).toBe(false);
    expect(parseExpectations([{ path: '/a', count: {} }])).toMatchObject({ ok: false, problems: ['0.count: Give count.min, count.max or both.'] });
    expect(parseExpectations([]).ok).toBe(false);
  });
});

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

describe('request checks: admin API', () => {
  it('answers POST /__admin/requests/check from the request log, after a given id', async () => {
    const { backend, url } = await serve(todos());
    const admin = (body: unknown): Promise<Response> =>
      fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/requests/check`, { method: 'POST', headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    await fetch(`${url}/todos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Buy milk' }) });
    const firstId = backend.engine.requests.snapshot().at(-1)?.id ?? 0;
    await fetch(`${url}/todos/1`);

    const response = await admin({ expectations: [{ method: 'POST', path: '/todos', body: { title: 'Buy milk' }, count: 1 }, { method: 'GET', path: '/todos/:id' }] });
    expect(response.status).toBe(200);
    const report = (await response.json()) as ExpectationReport;
    expect(report.ok).toBe(true);
    expect(report.results[0]).toMatchObject({ found: 1, requestIds: [firstId] });

    const later = (await (await admin({ expectations: [{ method: 'POST', path: '/todos' }], after: firstId })).json()) as ExpectationReport;
    expect(later.ok).toBe(false);
    expect(later.results[0]?.found).toBe(0);
  });

  it('refuses a malformed check with 400 and says why', async () => {
    const { backend } = await serve(todos());
    const admin = (body: unknown): Promise<Response> =>
      fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/requests/check`, { method: 'POST', headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const bad = await admin({ expectations: [{ path: 'todos' }] });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { detail: string }).detail).toBe('Invalid expectations: 0.path: A path starts with /.');
    expect((await admin({ expectations: [{ path: '/todos' }], after: -1 })).status).toBe(400);
    expect((await admin({ expectations: [{ path: '/todos' }], since: 'x' })).status).toBe(400);
    expect((await admin({})).status).toBe(400);
  });
});

describe('request checks: test kit', () => {
  const kit = (): TempoBackend => {
    const backend = setupTempoBackend({ source: FIXTURE, hooks: false });
    kits.push(backend);
    return backend;
  };
  const create = (backend: TempoBackend, body: unknown): Promise<Response> => fetch(`${backend.url}/products`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('expectRequest passes on a match and throws a readable error otherwise', async () => {
    const backend = kit();
    await backend.start();
    await create(backend, { title: 'Lamp', price: 20 });
    expect(backend.expectRequest({ method: 'POST', path: '/products', body: { title: 'Lamp' }, count: 1 }).found).toBe(1);
    expect(() => backend.expectRequest({ method: 'POST', path: '/products', body: { price: 25 } })).toThrow(
      /^Expected POST \/products with a body matching \{"price":25\}, at least once, but none matched \(closest: request \d+, body\.price was 20, expected 25\)\.\n {7}request \d+ POST \/products: body\.price was 20, expected 25$/,
    );
    expect(() => backend.expectRequest({ path: 'products' })).toThrow('Invalid request expectation: path: A path starts with /.');
  });

  it('only sees requests since the last reset, and keeps to a window on the test clock', async () => {
    const backend = kit();
    await backend.start();
    await fetch(`${backend.url}/products/1`);
    backend.reset();
    expect(backend.checkRequests([{ path: '/products/:id' }]).ok).toBe(false);
    backend.time.set('2026-12-12T10:00:00Z');
    await fetch(`${backend.url}/products/2`);
    backend.time.set('2026-12-12T11:00:00Z');
    await fetch(`${backend.url}/products/3`);
    const report = backend.checkRequests([
      { path: '/products/:id', count: 2 },
      { path: '/products/:id', since: '2026-12-12T10:30:00Z', count: 1 },
    ]);
    expect(report.ok).toBe(true);
  });

  it('waitForRequest resolves when the request arrives, and rejects with the same message on timeout', async () => {
    const backend = kit();
    await backend.start();
    const waiting = backend.waitForRequest({ method: 'GET', path: '/products/search' }, { timeoutMs: 2000 });
    setTimeout(() => void fetch(`${backend.url}/products/search?q=lamp`), 20);
    expect((await waiting).found).toBe(1);
    await expect(backend.waitForRequest({ method: 'DELETE', path: '/products/:id' }, { timeoutMs: 50 })).rejects.toThrow(/^Expected DELETE \/products\/:id, at least once, but none matched \(closest: request \d+, method was GET\)\./);
  });
});

describe('request checks: mockyard expect', () => {
  it('checks the request files of a served backend and exits 1 when a check fails', async () => {
    const { dir, url, backend } = await serve(todos());
    await fetch(`${url}/todos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Buy milk' }) });
    await fetch(`${url}/todos?limit=5`);
    await backend.stop();
    const files = tempDir();
    const good = join(files, 'good.json');
    writeFileSync(good, JSON.stringify({ expectations: [{ method: 'POST', path: '/todos', body: { title: 'Buy milk' } }, { method: 'GET', path: '/todos', query: { limit: '5' }, count: 1 }] }));
    const ok = spawnSync('node', [CLI, 'expect', dir, '--file', good], { encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('All 2 request checks passed.');

    const bad = join(files, 'bad.json');
    writeFileSync(bad, JSON.stringify([{ name: 'deleted', method: 'DELETE', path: '/todos/:id' }]));
    const failed = spawnSync('node', [CLI, 'expect', dir, '--file', bad, '--json'], { encoding: 'utf8' });
    expect(failed.status).toBe(1);
    expect((JSON.parse(failed.stdout) as ExpectationReport).results[0]).toMatchObject({ name: 'deleted', ok: false, found: 0 });

    const late = spawnSync('node', [CLI, 'expect', dir, '--file', good, '--since', '2999-01-01T00:00:00Z'], { encoding: 'utf8' });
    expect(late.status).toBe(1);
    expect(late.stdout).toContain('2 of 2 request checks failed.');
  });

  it('says what is wrong with an expectations file', () => {
    const files = tempDir();
    const file = join(files, 'broken.json');
    writeFileSync(file, '[{"path": "todos"}]');
    const result = spawnSync('node', [CLI, 'expect', files, '--file', file], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`Invalid expectations in ${file}: 0.path: A path starts with /.`);
    expect(spawnSync('node', [CLI, 'expect', files], { encoding: 'utf8' }).stderr).toContain('expect needs --file');
    expect(readFileSync(file, 'utf8')).toBe('[{"path": "todos"}]');
  });
});
