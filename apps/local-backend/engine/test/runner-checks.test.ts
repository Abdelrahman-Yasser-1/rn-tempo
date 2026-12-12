import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { jsonPath, parseChecks, parseExtracts, runChecks, type CheckedResponse } from '../src/runner/checks.ts';
import { crudEndpoints } from '../src/folder.ts';
import { formatRunReport, junitReport } from '../src/runner/collection.ts';
import type { BackendInput } from '../src/schema.ts';
import type { RunnerChecksOutcome, RunnerRunReport, SavedRequest } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

let api: Server;
let apiBase = '';
const seen: { url: string | undefined; auth: string | undefined }[] = [];

beforeAll(async () => {
  // A small API: /login answers a token, /me wants it, /fail answers 500.
  api = createServer((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/login') {
      res.setHeader('x-session', 's-42');
      res.end(JSON.stringify({ data: { token: 'tok-123', user: { name: 'Mona', roles: ['admin', 'editor'] } } }));
    } else if (req.url === '/me') {
      res.statusCode = req.headers.authorization === 'Bearer tok-123' ? 200 : 401;
      res.end(JSON.stringify({ ok: res.statusCode === 200 }));
    } else {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: 'boom' }));
    }
  });
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done));
  apiBase = `http://127.0.0.1:${String((api.address() as AddressInfo).port)}`;
});

afterAll(async () => {
  api.closeAllConnections();
  await new Promise<void>((done) => api.close(() => done()));
});

afterEach(async () => {
  await stopAll();
  seen.length = 0;
});

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: Record<string, unknown> & { detail?: string } }>;

async function admin(): Promise<{ call: Call; dir: string }> {
  const { backend, dir } = await serve(todos());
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

const response = (body: unknown, extra: Partial<CheckedResponse> = {}): CheckedResponse => ({
  status: 200,
  headers: [
    { name: 'Content-Type', value: 'application/json' },
    { name: 'Set-Cookie', value: 'a=1' },
    { name: 'set-cookie', value: 'b=2' },
  ],
  encoding: 'utf8',
  body: typeof body === 'string' ? body : JSON.stringify(body),
  timing: { totalMs: 42.4 },
  ...extra,
});

describe('checks: reading a response', () => {
  it('reads JSON paths', () => {
    expect(jsonPath('$.data.items[0].id')).toEqual([{ key: 'data' }, { key: 'items' }, { index: 0 }, { key: 'id' }]);
    expect(jsonPath('user["first name"].x')).toEqual([{ key: 'user' }, { key: 'first name' }, { key: 'x' }]);
    expect(jsonPath("['a.b']")).toEqual([{ key: 'a.b' }]);
    expect(() => jsonPath('a..b')).toThrow(/a name is empty/);
    expect(() => jsonPath('a[x]')).toThrow(/neither a number nor a quoted name/);
    expect(() => jsonPath('a[0')).toThrow(/not closed/);
    expect(() => jsonPath('a.')).toThrow(/ends with a dot/);
  });

  it('checks the status, headers, JSON, body and time', () => {
    const outcome = runChecks(
      response({ data: { token: 'tok', count: 3, items: [{ id: 7 }, { id: 8 }], flag: false, none: null } }),
      [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'header', path: 'content-type', op: 'contains', value: 'json' },
        { source: 'header', path: 'set-cookie', op: 'equals', value: 'a=1, b=2' },
        { source: 'header', path: 'x-missing', op: 'notExists' },
        { source: 'json', path: 'data.token', op: 'equals', value: 'tok' },
        { source: 'json', path: 'data.count', op: 'greaterThan', value: '2' },
        { source: 'json', path: 'data.items.length', op: 'equals', value: '2' },
        { source: 'json', path: 'data.items[1].id', op: 'lessThan', value: '10' },
        { source: 'json', path: 'data.flag', op: 'equals', value: 'false' },
        { source: 'json', path: 'data.none', op: 'exists' },
        { source: 'json', path: 'data.items[0]', op: 'equals', value: '{"id":7}' },
        { source: 'json', path: 'data.nope', op: 'notExists' },
        { source: 'body', op: 'notContains', value: 'error' },
        { source: 'time', op: 'lessThan', value: '1000' },
      ],
      [],
    );
    expect(outcome.results.filter((result) => !result.passed)).toEqual([]);
    expect(outcome.passed).toBe(true);
    expect(outcome.results[13]?.actual).toBe('42');
  });

  it('says why a check failed', () => {
    const outcome = runChecks(
      response({ data: { token: 'tok', name: 'x'.repeat(300) } }, { status: 404 }),
      [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'json', path: 'data.missing', op: 'exists' },
        { source: 'json', path: 'data.token', op: 'greaterThan', value: '1' },
        { source: 'json', path: 'data.name', op: 'notEquals', value: 'y' },
        { source: 'header', path: 'x-none', op: 'notEquals', value: 'a' },
      ],
      [],
    );
    expect(outcome.passed).toBe(false);
    expect(outcome.results.map((result) => result.message)).toEqual([
      'Expected the status to equal "200". It is "404".',
      'Expected data.missing to exist. There is no value at data.missing.',
      'Expected data.token to be more than 1. "tok" is not a number.',
      undefined,
      'Expected the header x-none not to equal "a". There is no header x-none.',
    ]);
    expect(outcome.results[3]?.actual).toHaveLength(201);
    const notJson = runChecks(response('<html>'), [{ source: 'json', path: 'a', op: 'exists' }], []);
    expect(notJson.results[0]?.message).toBe('Expected a to exist. The body is not JSON.');
    const binary = runChecks(response('AAEC', { encoding: 'base64' }), [{ source: 'body', op: 'contains', value: 'a' }], []);
    expect(binary.results[0]?.message).toBe('Expected the body to contain "a". The body is not text.');
  });

  it('extracts values into variables and names the ones it could not find', () => {
    const outcome: RunnerChecksOutcome = runChecks(
      response({ data: { token: 'tok', id: 5, user: { name: 'Mona' } } }),
      [],
      [
        { variable: 'token', source: 'json', path: 'data.token' },
        { variable: 'id', source: 'json', path: 'data.id' },
        { variable: 'user', source: 'json', path: 'data.user' },
        { variable: 'type', source: 'header', path: 'Content-Type' },
        { variable: 'gone', source: 'json', path: 'data.gone' },
      ],
    );
    expect(outcome.variables).toEqual({ token: 'tok', id: '5', user: '{"name":"Mona"}', type: 'application/json' });
    expect(outcome.missing).toEqual(['gone']);
    expect(outcome.passed).toBe(false);
  });

  it('refuses checks and extracts that cannot work', () => {
    expect(() => parseChecks([{ source: 'json', op: 'exists' }])).toThrow(/needs a "path"/);
    expect(() => parseChecks([{ source: 'status', path: 'x', op: 'equals', value: '1' }])).toThrow(/has no "path"/);
    expect(() => parseChecks([{ source: 'status', op: 'equals' }])).toThrow(/needs a "value"/);
    expect(() => parseChecks([{ source: 'status', op: 'exists', value: '1' }])).toThrow(/takes no "value"/);
    expect(() => parseChecks([{ source: 'time', op: 'lessThan', value: 'soon' }])).toThrow(/compares numbers/);
    expect(() => parseChecks([{ source: 'json', path: 'a..b', op: 'exists' }])).toThrow(/a name is empty/);
    expect(() => parseChecks([{ source: 'cookie', op: 'exists' }])).toThrow(/checks\.0\.source/);
    expect(() => parseChecks(Array.from({ length: 51 }, () => ({ source: 'status', op: 'exists' })))).toThrow();
    expect(() => parseExtracts([{ variable: 'a b', source: 'json', path: 'x' }])).toThrow(/variable name/);
    expect(() => parseExtracts([{ variable: 'a', source: 'body', path: 'x' }])).toThrow(/extract\.0\.source/);
    expect(() => parseExtracts([{ variable: 'a', source: 'json', path: 'x' }, { variable: 'a', source: 'header', path: 'y' }])).toThrow(/set twice/);
  });
});

describe('checks: the admin route', () => {
  it('runs checks and extracts on a runner response', async () => {
    const { call } = await admin();
    const sent = await call('POST', '/runner/send', { request: { method: 'GET', url: `${apiBase}/login`, headers: [] } });
    expect(sent.status).toBe(200);
    const checked = await call('POST', '/runner/checks', {
      response: sent.json,
      checks: [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'json', path: 'data.user.roles.length', op: 'equals', value: '3' },
      ],
      extract: [{ variable: 'token', source: 'json', path: 'data.token' }],
    });
    expect(checked.status).toBe(200);
    expect(checked.json).toMatchObject({ passed: false, variables: { token: 'tok-123' }, missing: [] });
    expect((checked.json.results as { passed: boolean }[]).map((result) => result.passed)).toEqual([true, false]);
    const bad = await call('POST', '/runner/checks', { response: sent.json, checks: [{ source: 'json', op: 'exists' }] });
    expect(bad.status).toBe(400);
    expect(bad.json.detail).toMatch(/needs a "path"/);
    expect((await call('POST', '/runner/checks', { response: sent.json, other: 1 })).status).toBe(400);
  });
});

describe('checks: saved requests and collection runs', () => {
  function save(dir: string, path: string, content: unknown): void {
    const file = join(dir, 'requests', `${path}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(content));
  }

  it('saves checks and extracts with a request and reads them back', async () => {
    const { call, dir } = await admin();
    const input = {
      request: { method: 'POST', url: '{{api}}/login', headers: [] },
      checks: [{ source: 'status', op: 'equals', value: '200' }],
      extract: [{ variable: 'token', source: 'json', path: 'data.token' }],
    };
    expect((await call('PUT', `/runner/request?path=${encodeURIComponent('Auth/1 Login')}`, input)).status).toBeLessThan(300);
    const file = JSON.parse(readFileSync(join(dir, 'requests', 'Auth', '1 Login.json'), 'utf8')) as Record<string, unknown>;
    expect(file).toMatchObject({ checks: input.checks, extract: input.extract });
    const read = await call('GET', `/runner/request?path=${encodeURIComponent('Auth/1 Login')}`);
    expect(read.json as unknown as SavedRequest).toMatchObject({ checks: input.checks, extract: input.extract });
    const refused = await call('PUT', `/runner/request?path=${encodeURIComponent('Auth/2 Bad')}`, { ...input, checks: [{ source: 'status', op: 'equals' }] });
    expect(refused.status).toBe(400);
    expect(refused.json.detail).toMatch(/checks\.0: "equals" needs a "value"/);
  });

  it('chains the login token and fails a request whose check fails', async () => {
    const { call, dir } = await admin();
    save(dir, 'Flow/1 Login', { method: 'POST', url: `${apiBase}/login`, headers: [], checks: [{ source: 'json', path: 'data.user.name', op: 'equals', value: 'Mona' }], extract: [{ variable: 'token', source: 'json', path: 'data.token' }, { variable: 'session', source: 'header', path: 'x-session' }] });
    save(dir, 'Flow/2 Me', { method: 'GET', url: `${apiBase}/me`, headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }], checks: [{ source: 'json', path: 'ok', op: 'equals', value: 'true' }] });
    save(dir, 'Flow/3 Fail expected', { method: 'GET', url: `${apiBase}/fail`, headers: [], checks: [{ source: 'status', op: 'equals', value: '500' }] });
    save(dir, 'Flow/4 Wrong', { method: 'GET', url: `${apiBase}/me`, headers: [], checks: [{ source: 'status', op: 'equals', value: '200' }] });
    save(dir, 'Flow/5 Extract only', { method: 'GET', url: `${apiBase}/fail`, headers: [], extract: [{ variable: 'nothing', source: 'json', path: 'missing' }] });
    const run = await call('POST', '/runner/run', { collection: 'Flow' });
    expect(run.status).toBe(200);
    const report = run.json as unknown as RunnerRunReport;
    expect(report.results.map((result) => [result.name, result.passed])).toEqual([
      ['1 Login', true],
      ['2 Me', true],
      ['3 Fail expected', true],
      ['4 Wrong', false],
      ['5 Extract only', false],
    ]);
    expect(seen[1]?.auth).toBe('Bearer tok-123');
    expect(report.results[0]?.extracted).toEqual(['token', 'session']);
    expect(JSON.stringify(report)).not.toContain('tok-123');
    expect(report.results[3]?.error).toBe('Expected the status to equal "200". It is "401".');
    expect(report.results[4]?.error).toBe('Answered 500 Internal Server Error. Could not set {{nothing}}: no value at missing.');
    expect(report.results[2]?.checks?.[0]).toMatchObject({ passed: true, actual: '500' });
    expect(junitReport(report)).toContain('type="check"');
    expect(formatRunReport(report)).toMatch(/pass {2}POST Flow\/1 Login {2}200 {2}\d+ ms {2}1 check\n/);
  });

  it('fails a request whose file holds a check that cannot work', async () => {
    const { call, dir } = await admin();
    save(dir, 'Broken/1 Bad check', { method: 'GET', url: `${apiBase}/me`, headers: [], checks: [{ source: 'json', op: 'exists' }] });
    const report = (await call('POST', '/runner/run', { collection: 'Broken' })).json as unknown as RunnerRunReport;
    expect(report.results[0]).toMatchObject({ passed: false });
    expect(report.results[0]?.error).toMatch(/Could not be read: .*needs a "path"/);
  });
});
