import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { runnerAuditBody } from '../src/admin-runner.ts';
import { crudEndpoints } from '../src/folder.ts';
import { parseSaveScenario, scenarioFromResponse } from '../src/runner/save-scenario.ts';
import type { BackendInput } from '../src/schema.ts';
import type { RunnerSaveScenario } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: Record<string, unknown> & { detail?: string } }>;

async function admin(options: Parameters<typeof serve>[1] = {}): Promise<{ call: Call; dir: string; url: string }> {
  const { backend, dir, url } = await serve(todos(), options);
  const call: Call = async (method, path, body) => {
    const response = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, {
      method,
      headers: { authorization: `Bearer ${backend.admin.token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: (await response.json()) as Record<string, unknown> };
  };
  return { call, dir, url };
}

const response = (overrides: Partial<RunnerSaveScenario['response']> = {}): RunnerSaveScenario['response'] => ({
  status: 200,
  headers: [
    { name: 'Content-Type', value: 'application/json' },
    { name: 'Date', value: 'Sat, 12 Dec 2026 10:00:00 GMT' },
    { name: 'Set-Cookie', value: 'sid=secret' },
    { name: 'X-Total-Count', value: '1' },
    { name: 'Link', value: '<a>; rel="next"' },
    { name: 'Link', value: '<b>; rel="last"' },
  ],
  encoding: 'utf8',
  body: '{"id":5,"title":"Write {{the}} report","__proto__":"kept"}',
  ...overrides,
});

describe('save as scenario: the scenario a response makes', () => {
  it('keeps the status, the JSON body as it is and the headers worth keeping', () => {
    const { scenario, droppedHeaders } = scenarioFromResponse(response());
    expect(scenario.status).toBe(200);
    expect(scenario.body).toEqual({ id: 5, title: 'Write \\{{the}} report', ['__proto__']: 'kept' });
    expect(Object.getPrototypeOf(scenario.body)).toBe(Object.prototype);
    expect(scenario.headers).toEqual({ 'x-total-count': '1', link: '<a>; rel="next", <b>; rel="last"' });
    expect(droppedHeaders).toEqual(['content-type', 'date', 'set-cookie']);
  });

  it('saves an empty body as no body, and refuses what a scenario cannot answer', () => {
    expect(scenarioFromResponse(response({ status: 204, body: '', headers: [] }))).toEqual({ scenario: { status: 204 }, droppedHeaders: [] });
    expect(() => scenarioFromResponse(response({ body: '<html></html>' }))).toThrow(/not JSON/);
    expect(() => scenarioFromResponse(response({ encoding: 'base64', body: 'AAEC' }))).toThrow(/binary/);
    expect(() => scenarioFromResponse(response({ truncated: true }))).toThrow(/cut short/);
    expect(() => scenarioFromResponse(response({ body: '{"template":"error"}' }))).toThrow(/template/);
    expect(() => scenarioFromResponse(response({ body: JSON.stringify(Array.from({ length: 100_000 }, (_, index) => index)) }))).toThrow(/too large/);
  });

  it('reads the route body and refuses what is not one', () => {
    const base = { method: 'get', url: 'https://api.example.com/todos/5', name: 'Recorded', response: response() };
    expect(parseSaveScenario(base)).toMatchObject({ method: 'GET', name: 'Recorded' });
    expect(() => parseSaveScenario({ ...base, name: 'notFound' })).toThrow(/built-in/);
    expect(() => parseSaveScenario({ ...base, name: ' Padded' })).toThrow(/no space/);
    expect(() => parseSaveScenario({ ...base, method: 'TRACE' })).toThrow(/"method"/);
    expect(() => parseSaveScenario({ ...base, extra: true })).toThrow(/"extra" is not part/);
    expect(() => parseSaveScenario({ ...base, response: { ...response(), status: 99 } })).toThrow(/status/);
    expect(() => parseSaveScenario({ ...base, response: { ...response(), headers: [{ name: 'x' }] } })).toThrow(/headers/);
  });

  it('hides sensitive response headers in the audit', () => {
    const audited = runnerAuditBody('POST /runner/save-scenario', { name: 'x', response: { headers: [{ name: 'Set-Cookie', value: 'sid=1' }, { name: 'X-Total-Count', value: '1' }] } }) as { response: { headers: unknown[] } };
    expect(audited.response.headers).toEqual([
      { name: 'Set-Cookie', value: '[REDACTED]' },
      { name: 'X-Total-Count', value: '1' },
    ]);
  });
});

describe('save as scenario: the admin route', () => {
  it('saves a response from another server on the endpoint that answers its path, and the mock answers it as it was', async () => {
    const { call, dir, url } = await admin();
    const saved = await call('POST', '/runner/save-scenario', { method: 'GET', url: 'https://api.example.com/todos/5?expand=1', name: 'Recorded', response: response() });
    expect(saved.status).toBe(201);
    expect(saved.json).toMatchObject({ endpointId: 'todos.get', name: 'Recorded', created: true, droppedHeaders: ['content-type', 'date', 'set-cookie'] });
    const onDisk = JSON.parse(readFileSync(join(dir, 'backend.json'), 'utf8')) as { endpoints: { id: string; scenarios?: Record<string, unknown> }[] };
    expect(onDisk.endpoints.find((endpoint) => endpoint.id === 'todos.get')?.scenarios?.Recorded).toMatchObject({ status: 200, headers: { 'x-total-count': '1' } });

    const answer = await fetch(`${url}/todos/5`, { headers: { 'x-tempo-scenario': 'Recorded' } });
    expect(answer.status).toBe(200);
    expect(answer.headers.get('x-total-count')).toBe('1');
    expect(await answer.json()).toEqual({ id: 5, title: 'Write {{the}} report', ['__proto__']: 'kept' });

    const again = await call('POST', '/runner/save-scenario', { method: 'GET', url: '/todos/5', name: 'Recorded', response: response({ status: 500, body: '{"error":"boom"}', headers: [] }) });
    expect(again.status).toBe(409);
    expect(again.json.confirmRequired).toBe(true);
    const replaced = await call('POST', '/runner/save-scenario', { method: 'GET', url: '/todos/5', name: 'Recorded', response: response({ status: 500, body: '{"error":"boom"}', headers: [] }), replace: true });
    expect(replaced.status).toBe(200);
    expect(replaced.json).toMatchObject({ created: false, scenario: { status: 500, body: { error: 'boom' } } });
    const failing = await fetch(`${url}/todos/5`, { headers: { 'x-tempo-scenario': 'Recorded' } });
    expect(failing.status).toBe(500);
  });

  it('takes an endpoint by id, and answers 404 when no endpoint answers the path', async () => {
    const { call } = await admin();
    const picked = await call('POST', '/runner/save-scenario', { method: 'GET', url: 'https://elsewhere.test/anything', endpointId: 'todos.list', name: 'Empty list', response: response({ body: '{"todos":[]}' }) });
    expect(picked.json).toMatchObject({ endpointId: 'todos.list', created: true });
    const none = await call('POST', '/runner/save-scenario', { method: 'GET', url: 'https://elsewhere.test/anything', name: 'Lost', response: response() });
    expect(none.status).toBe(404);
    expect(none.json.detail).toContain('Send "endpointId"');
    expect((await call('POST', '/runner/save-scenario', { method: 'GET', url: '/todos', endpointId: 'nope', name: 'Lost', response: response() })).status).toBe(404);
    expect((await call('POST', '/runner/save-scenario', { method: 'GET', url: '/todos', name: 'Html', response: response({ body: '<p>' }) })).status).toBe(400);
  });

  it('on a team server, takes the backend path off before matching', async () => {
    const { call } = await admin({ mounted: { prefix: '/b/todo' } });
    const saved = await call('POST', '/runner/save-scenario', { method: 'POST', url: '/b/todo/todos', name: 'Created', response: response({ status: 201, body: '{"id":1}', headers: [] }) });
    expect(saved.json).toMatchObject({ endpointId: 'todos.create', created: true, scenario: { status: 201, body: { id: 1 } } });
  });
});
