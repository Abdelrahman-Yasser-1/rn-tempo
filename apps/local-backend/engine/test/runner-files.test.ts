import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { runnerAuditBody } from '../src/admin-runner.ts';
import { crudEndpoints } from '../src/folder.ts';
import { checkName, MAX_HISTORY, RunnerFiles, splitPath } from '../src/runner/files.ts';
import { SecretStore } from '../src/secrets.ts';
import type { RunnerEnvironment, RunnerHistoryEntry, RunnerTree, SavedRequest } from '../src/shared/admin-api.ts';
import type { BackendInput } from '../src/schema.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

let echo: Server;
let echoBase = '';

beforeAll(async () => {
  echo = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ url: req.url, headers: req.headers }));
  });
  await new Promise<void>((done) => echo.listen(0, '127.0.0.1', done));
  echoBase = `http://127.0.0.1:${String((echo.address() as AddressInfo).port)}`;
});

afterAll(async () => {
  echo.closeAllConnections();
  await new Promise<void>((done) => echo.close(() => done()));
});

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

const q = (path: string): string => `?path=${encodeURIComponent(path)}`;
const listTodos = { request: { method: 'GET', url: '{{baseUrl}}/todos', headers: [] } };

describe('runner files: names and paths', () => {
  it('takes names every system can store, and nothing hidden or outside', () => {
    expect(checkName('Sign in', 'request')).toBe('Sign in');
    for (const bad of ['', '.git', '..', 'a/b', 'a\\b', 'what?', 'trailing.', ' lead', 'CON', 'nul.txt', 'x'.repeat(121)]) expect(() => checkName(bad, 'request')).toThrow();
    expect(splitPath('Todos/Auth/Sign in', 'request')).toEqual(['Todos', 'Auth', 'Sign in']);
    expect(() => splitPath('Lonely', 'request')).toThrow(/inside a collection/);
    expect(splitPath('Todos', 'folder')).toEqual(['Todos']);
    expect(() => splitPath('Todos/../../etc', 'folder')).toThrow();
    expect(() => splitPath('a/b/c/d/e/f/g/h/i', 'folder')).toThrow(/at most 8/);
  });

  it('keeps the newest 200 history entries', () => {
    const dir = tempDir();
    mkdirSync(join(dir, '.data'));
    const files = new RunnerFiles({ dir, dataDir: join(dir, '.data'), secrets: new SecretStore(join(dir, '.data')), baseUrl: () => '' });
    for (let index = 0; index < MAX_HISTORY + 5; index += 1) files.record({ at: String(index), request: { method: 'GET', url: `https://x.test/${String(index)}`, headers: [] } });
    const history = files.history();
    expect(history).toHaveLength(MAX_HISTORY);
    expect(history[0]?.at).toBe(String(MAX_HISTORY + 4));
  });

  it('hides credentials in the audit copy of a runner body', () => {
    const sent = runnerAuditBody('POST /runner/send', { request: { method: 'GET', url: 'https://x.test', headers: [{ name: 'Authorization', value: 'Bearer t1' }, { name: 'X-Api-Key', value: 'k1' }, { name: 'Accept', value: 'text/plain' }] }, variables: { token: 't1' } });
    expect(sent).toEqual({ request: { method: 'GET', url: 'https://x.test', headers: [{ name: 'Authorization', value: '[REDACTED]' }, { name: 'X-Api-Key', value: '[REDACTED]' }, { name: 'Accept', value: 'text/plain' }] }, variables: { token: '[REDACTED]' } });
    const environment = runnerAuditBody('PUT /runner/environments/:name', { variables: [{ name: 'token', value: 't1', secret: true }, { name: 'host', value: 'x.test' }] });
    expect(environment).toEqual({ variables: [{ name: 'token', value: '[REDACTED]', secret: true }, { name: 'host', value: 'x.test' }] });
    const example = runnerAuditBody('PUT /runner/example', { name: '200', status: 200, headers: [{ name: 'Set-Cookie', value: 'sid=1' }, { name: 'Content-Type', value: 'text/plain' }], body: '' });
    expect(example).toMatchObject({ headers: [{ name: 'Set-Cookie', value: '[REDACTED]' }, { name: 'Content-Type', value: 'text/plain' }] });
  });
});

describe('runner files: saved requests', () => {
  it('saves one plain JSON file per request, in real folders', async () => {
    const { call, dir } = await admin();
    const created = await call('PUT', `/runner/request${q('Todos/Auth/Sign in')}`, { request: { method: 'post', url: '{{baseUrl}}/auth/login', headers: [{ name: 'Content-Type', value: 'application/json' }], body: { kind: 'json', text: '{"username":"ann"}' } }, settings: { timeoutMs: 5000 }, description: 'Signs Ann in.' });
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ path: 'Todos/Auth/Sign in', name: 'Sign in', request: { method: 'POST' }, settings: { timeoutMs: 5000 }, description: 'Signs Ann in.' });
    const file = join(dir, 'requests', 'Todos', 'Auth', 'Sign in.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ method: 'POST', url: '{{baseUrl}}/auth/login', headers: [{ name: 'Content-Type', value: 'application/json' }], body: { kind: 'json', text: '{"username":"ann"}' }, settings: { timeoutMs: 5000 }, description: 'Signs Ann in.' });
    expect(readFileSync(file, 'utf8').endsWith('}\n')).toBe(true);

    const again = await call('PUT', `/runner/request${q('Todos/Auth/Sign in')}`, { request: { method: 'POST', url: '{{baseUrl}}/auth/login', headers: [] } });
    expect(again.status).toBe(200);
    expect((await call('GET', `/runner/request${q('Todos/Auth/Sign in')}`)).json).toEqual({ path: 'Todos/Auth/Sign in', name: 'Sign in', request: { method: 'POST', url: '{{baseUrl}}/auth/login', headers: [] } });

    expect((await call('PUT', `/runner/request${q('Todos/List')}`, { request: { method: 'GET', url: 'x', headers: [] }, extra: 1 })).status).toBe(400);
    expect((await call('PUT', `/runner/request${q('Todos/Bad')}`, { request: { method: 'GET', headers: [] } })).status).toBe(400);
    expect((await call('PUT', `/runner/request${q('../outside')}`, listTodos)).status).toBe(400);
    expect((await call('GET', `/runner/request${q('Todos/Nope')}`)).status).toBe(404);
  });

  it('lists the collections as a tree, numbers in order, and reports files it cannot read', async () => {
    const { call, dir } = await admin();
    for (const path of ['Todos/10 Delete', 'Todos/2 Create', 'Todos/Auth/Sign in', 'Users/List']) expect((await call('PUT', `/runner/request${q(path)}`, listTodos)).status).toBe(201);
    writeFileSync(join(dir, 'requests', 'Todos', 'Broken.json'), '{ not json');
    writeFileSync(join(dir, 'requests', 'Todos', 'notes.txt'), 'ignored');
    expect((await call('POST', '/runner/folders', { path: 'Empty' })).status).toBe(201);
    const tree = (await call('GET', '/runner/requests')).json as unknown as RunnerTree;
    expect(tree.collections.map((collection) => collection.name)).toEqual(['Empty', 'Todos', 'Users']);
    const todosFolder = tree.collections[1];
    expect(todosFolder?.requests.map((request) => request.name)).toEqual(['2 Create', '10 Delete']);
    expect(todosFolder?.folders[0]).toMatchObject({ path: 'Todos/Auth', requests: [{ path: 'Todos/Auth/Sign in', method: 'GET', url: '{{baseUrl}}/todos' }] });
    expect(tree.problems).toEqual([{ path: 'Todos/Broken', message: 'Not valid JSON.' }]);
  });

  it('moves and deletes requests and folders without overwriting anything', async () => {
    const { call, dir } = await admin();
    for (const path of ['Todos/List', 'Todos/Create', 'Todos/Auth/Sign in']) await call('PUT', `/runner/request${q(path)}`, listTodos);
    expect((await call('POST', '/runner/move', { from: 'Todos/List', to: 'Todos/List all' })).json).toEqual({ path: 'Todos/List all', kind: 'request' });
    expect((await call('POST', '/runner/move', { from: 'Todos/Create', to: 'Todos/List all' })).status).toBe(409);
    expect((await call('POST', '/runner/move', { from: 'Todos/Auth', to: 'Auth' })).json).toEqual({ path: 'Auth', kind: 'folder' });
    expect(existsSync(join(dir, 'requests', 'Auth', 'Sign in.json'))).toBe(true);
    expect((await call('POST', '/runner/move', { from: 'Todos', to: 'Todos/Inner' })).status).toBe(400);
    expect((await call('POST', '/runner/move', { from: 'Nope', to: 'Other' })).status).toBe(404);

    expect((await call('DELETE', `/runner/request${q('Todos/Create')}`)).status).toBe(200);
    expect((await call('DELETE', `/runner/request${q('Todos/Create')}`)).status).toBe(404);
    const refused = await call('DELETE', `/runner/folders${q('Todos')}`);
    expect(refused.status).toBe(409);
    expect(refused.json.confirmRequired).toBe(true);
    expect((await call('DELETE', `/runner/folders${q('Todos')}&confirm=true`)).status).toBe(200);
    expect(existsSync(join(dir, 'requests', 'Todos'))).toBe(false);
    expect((await call('POST', '/runner/folders', { path: 'Auth' })).status).toBe(409);
  });

  it('never follows a symbolic link out of the requests folder', async () => {
    const { call, dir } = await admin();
    const outside = tempDir();
    writeFileSync(join(outside, 'Secret.json'), JSON.stringify({ method: 'GET', url: 'https://x.test', headers: [] }));
    mkdirSync(join(dir, 'requests'));
    symlinkSync(outside, join(dir, 'requests', 'Linked'));
    expect((await call('GET', `/runner/request${q('Linked/Secret')}`)).status).toBe(409);
    expect((await call('PUT', `/runner/request${q('Linked/New')}`, listTodos)).status).toBe(409);
    expect(existsSync(join(outside, 'New.json'))).toBe(false);
    expect(((await call('GET', '/runner/requests')).json as unknown as RunnerTree).collections).toEqual([]);
  });
});

describe('runner files: environments and history', () => {
  it('has a built-in Local environment and keeps secret values out of the project', async () => {
    const { call, dir, url } = await admin();
    const listed = (await call('GET', '/runner/environments')).json as { environments: RunnerEnvironment[] };
    expect(listed.environments).toEqual([{ name: 'Local', builtIn: true, variables: [{ name: 'baseUrl', value: url }] }]);
    expect((await call('PUT', '/runner/environments/Local', { variables: [] })).status).toBe(400);

    const saved = await call('PUT', '/runner/environments/Echo', { variables: [{ name: 'host', value: echoBase }, { name: 'token', value: 'tk-1', secret: true }] });
    expect(saved.status).toBe(201);
    expect(saved.json).toEqual({ name: 'Echo', variables: [{ name: 'host', value: echoBase }, { name: 'token', secret: true, hasValue: true }] });
    expect(JSON.parse(readFileSync(join(dir, 'environments', 'Echo.json'), 'utf8'))).toEqual({ variables: [{ name: 'host', value: echoBase }, { name: 'token', secret: true }] });
    expect(readFileSync(join(dir, 'environments', 'Echo.json'), 'utf8')).not.toContain('tk-1');
    expect(readFileSync(join(dir, '.data', 'secrets.json'), 'utf8')).toContain('tk-1');

    // Saved again without the secret's value: the value is kept.
    expect((await call('PUT', '/runner/environments/Echo', { variables: [{ name: 'host', value: echoBase }, { name: 'token', secret: true }] })).status).toBe(200);
    const sent = await call('POST', '/runner/send', { request: { method: 'GET', url: '{{host}}/hello', headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }] }, environment: 'Echo' });
    expect(sent.status).toBe(200);
    expect((JSON.parse(sent.json.body as string) as { headers: Record<string, string> }).headers.authorization).toBe('Bearer tk-1');
    const overridden = await call('POST', '/runner/send', { request: { method: 'GET', url: '{{host}}/hello', headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }] }, environment: 'Echo', variables: { token: 'other' } });
    expect((JSON.parse(overridden.json.body as string) as { headers: Record<string, string> }).headers.authorization).toBe('Bearer other');
    const local = await call('POST', '/runner/send', { ...listTodos, environment: 'Local' });
    expect(local.json).toMatchObject({ status: 200 });
    expect((await call('POST', '/runner/send', { ...listTodos, environment: 'Nope' })).json.detail).toBe('No environment "Nope".');

    expect((await call('DELETE', '/runner/environments/Echo')).status).toBe(200);
    expect(readFileSync(join(dir, '.data', 'secrets.json'), 'utf8')).not.toContain('tk-1');
    expect((await call('DELETE', '/runner/environments/Echo')).status).toBe(404);
  });

  it('keeps a local history of sent requests, as written, newest first', async () => {
    const { call } = await admin();
    await call('POST', '/runner/send', { request: { method: 'GET', url: '{{host}}/one', headers: [] }, variables: { host: echoBase } });
    await call('POST', '/runner/send', { request: { method: 'GET', url: 'http://127.0.0.1:1/', headers: [] } });
    const history = (await call('GET', '/runner/history')).json as unknown as RunnerHistoryEntry[];
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({ request: { url: 'http://127.0.0.1:1/' }, error: '127.0.0.1:1 refused the connection. Is the server running?' });
    expect(history[1]).toMatchObject({ request: { url: '{{host}}/one' }, status: 200 });
    expect(typeof history[1]?.totalMs).toBe('number');
    expect((await call('DELETE', '/runner/history')).status).toBe(200);
    expect((await call('GET', '/runner/history')).json).toEqual([]);
  });

  it('on a team server: Local points at the backend path and nothing is kept in a history', async () => {
    const { call } = await admin({ mounted: { prefix: '/b/todo' } });
    const listed = (await call('GET', '/runner/environments')).json as { environments: RunnerEnvironment[] };
    expect(listed.environments[0]).toEqual({ name: 'Local', builtIn: true, variables: [{ name: 'baseUrl', value: '/b/todo' }] });
    const sent = await call('POST', '/runner/send', { ...listTodos, environment: 'Local' });
    expect(sent.json).toMatchObject({ status: 200, via: 'in-process' });
    expect((await call('GET', '/runner/history')).json).toEqual([]);
    const saved = (await call('PUT', `/runner/request${q('Shared/List')}`, listTodos)).json as unknown as SavedRequest;
    expect(saved.path).toBe('Shared/List');
  });
});
