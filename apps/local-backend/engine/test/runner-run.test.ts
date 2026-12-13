import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join, resolve } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { runnerAuditBody } from '../src/admin-runner.ts';
import { crudEndpoints } from '../src/folder.ts';
import { parseVars, servedBaseUrl } from '../src/run-cli.ts';
import { formatRunReport, junitReport, parseReport, parseRun } from '../src/runner/collection.ts';
import type { BackendInput } from '../src/schema.ts';
import type { RunnerRunReport } from '../src/shared/admin-api.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

const CLI = resolve(import.meta.dirname, '../src/cli.ts');

let echo: Server;
let echoBase = '';
const seen: { url: string | undefined; auth: string | undefined }[] = [];

beforeAll(async () => {
  echo = createServer((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization });
    res.statusCode = req.url?.startsWith('/fail') === true ? 500 : 200;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ url: req.url }));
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
  seen.length = 0;
});

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

/** Writes `requests/<path>.json` as the runner saves it. */
function saveRequest(dir: string, path: string, content: unknown): void {
  const file = join(dir, 'requests', `${path}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
}

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; json: Record<string, unknown> & { detail?: string } }>;

async function admin(options: Parameters<typeof serve>[1] = {}): Promise<{ call: Call; dir: string }> {
  const { backend, dir } = await serve(todos(), options);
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

/** Runs the CLI without blocking this process, so it can reach the servers the test started. */
function cli(args: string[]): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    child.on('close', (status) => done({ status, stdout, stderr }));
  });
}

const report = (overrides: Partial<RunnerRunReport> = {}): RunnerRunReport => ({
  collection: 'Shop',
  startedAt: '2026-12-12T10:00:00.123Z',
  totalMs: 1500,
  total: 2,
  passed: 1,
  failed: 1,
  results: [
    { path: 'Shop/1 List', name: '1 List', method: 'GET', url: '{{baseUrl}}/todos', passed: true, status: 200, totalMs: 12, size: 2 },
    { path: 'Shop/Auth/Sign <in> & "out"', name: 'Sign <in> & "out"', method: 'POST', url: '{{baseUrl}}/auth', passed: false, status: 401, totalMs: 7, size: 0, error: 'Answered 401 Unauthorized.\u0000' },
  ],
  ...overrides,
});

describe('collection run: input and reports', () => {
  it('reads a run and refuses what is not one', () => {
    expect(parseRun({ collection: 'Shop/Orders', environment: 'CI', variables: { token: 'x' } })).toEqual({ collection: 'Shop/Orders', environment: 'CI', variables: { token: 'x' } });
    expect(() => parseRun({ collection: '../etc' })).toThrow();
    expect(() => parseRun({ collection: 'Shop', extra: 1 })).toThrow(/"extra" is not part of a run/);
    expect(() => parseRun({ collection: 'Shop', variables: { n: 1 } })).toThrow(/not text/);
    expect(() => parseRun({ collection: 'Shop', environment: '' })).toThrow(/name of an environment/);
    expect(() => parseRun([])).toThrow();
    expect(parseRun({ collection: 'Shop', only: ['Shop/2 Missing'] })).toEqual({ collection: 'Shop', only: ['Shop/2 Missing'] });
    expect(() => parseRun({ collection: 'Shop', only: [] })).toThrow(/paths of requests/);
    expect(() => parseRun({ collection: 'Shop', only: [1] })).toThrow(/paths of requests/);
  });

  it('reads a report sent back for JUnit and refuses what is not one', () => {
    expect(parseReport({ report: report() })).toEqual(report());
    expect(() => parseReport(report())).toThrow(/"report"/);
    expect(() => parseReport({ report: { ...report(), results: [{ path: 'Shop/1 List', name: '1 List' }] } })).toThrow(/"report"/);
    expect(() => parseReport({ report: { ...report(), totalMs: '1' } })).toThrow(/"report"/);
    expect(() => parseReport({ report: { ...report(), results: [{ path: 'a', name: 'a', passed: false, checks: [{}] }] } })).toThrow(/"report"/);
  });

  it('writes JUnit XML a CI can read, escaping names and dropping what XML cannot hold', () => {
    const xml = junitReport(report({ environment: 'CI' }));
    expect(xml).toContain('<testsuites name="Shop (CI)" tests="2" failures="1" errors="0" time="1.500">');
    expect(xml).toContain('timestamp="2026-12-12T10:00:00"');
    expect(xml).toContain('<testcase classname="Shop" name="GET 1 List" time="0.012"/>');
    expect(xml).toContain('<testcase classname="Shop.Auth" name="POST Sign &lt;in&gt; &amp; &quot;out&quot;" time="0.007">');
    expect(xml).toContain('<failure message="Answered 401 Unauthorized." type="status"/>');
    expect(xml).not.toContain('\u0000');
  });

  it('writes a line per request for a terminal', () => {
    const text = formatRunReport(report());
    expect(text).toContain('  pass  GET Shop/1 List  200  12 ms');
    expect(text).toContain('  FAIL  POST Shop/Auth/Sign <in> & "out"  Answered 401 Unauthorized.');
    expect(text).toContain('1 passed, 1 failed, 2 in 1500 ms.');
    expect(formatRunReport(report({ total: 0, passed: 0, failed: 0, results: [] }))).toContain('No saved requests to run.');
  });

  it('reports a skipped live request in JUnit and on the terminal, apart from the failures', () => {
    const live = { path: 'Shop/Feed', name: 'Feed', method: 'WS', url: 'ws://localhost/feed', passed: false, skipped: true, error: 'A WebSocket stays open, so a run does not send it. Open it on its own.' };
    const withLive = report({ total: 3, skipped: 1, results: [...report().results, live] });
    expect(parseReport({ report: withLive })).toEqual(withLive);
    expect(() => parseReport({ report: { ...withLive, skipped: '1' } })).toThrow(/"report"/);
    const xml = junitReport(withLive);
    expect(xml).toContain('failures="1" errors="0" skipped="1"');
    expect(xml).toContain('<testcase classname="Shop" name="WS Feed" time="0.000">\n      <skipped message="A WebSocket stays open, so a run does not send it. Open it on its own."/>');
    const text = formatRunReport(withLive);
    expect(text).toContain('  skip  WS Shop/Feed  A WebSocket stays open');
    expect(text).toContain('1 passed, 1 failed, 1 skipped, 3 in 1500 ms.');
  });

  it('hides run variables in the audit', () => {
    expect(runnerAuditBody('POST /runner/run', { collection: 'Shop', variables: { token: 'abc' } })).toEqual({ collection: 'Shop', variables: { token: '[REDACTED]' } });
  });

  it('reads --var pairs and finds the address serve uses', () => {
    expect(parseVars(['token=a=b', 'empty='])).toEqual({ token: 'a=b', empty: '' });
    expect(() => parseVars(['=x'])).toThrow(/name=value/);
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify({ name: 'x', port: 4555 }));
    expect(servedBaseUrl(dir)).toBe('http://127.0.0.1:4555'); // https is asked for, but there is no certificate
  });
});

describe('collection run: the admin route', () => {
  it('runs a collection in name order, sub-folders where they fall, and reports what failed', async () => {
    const { call, dir } = await admin();
    saveRequest(dir, 'Shop/1 List', { method: 'GET', url: '{{baseUrl}}/todos', headers: [] });
    saveRequest(dir, 'Shop/2 Missing', { method: 'GET', url: '{{baseUrl}}/nope', headers: [] });
    saveRequest(dir, 'Shop/3 Nested/a Create', { method: 'POST', url: '{{baseUrl}}/todos', headers: [], body: { kind: 'json', text: '{"title":"Milk"}' } });
    saveRequest(dir, 'Shop/4 Broken', '{ not json');
    saveRequest(dir, 'Shop/10 Echo', { method: 'GET', url: `${echoBase}/echo`, headers: [{ name: 'authorization', value: 'Bearer {{token}}' }] });
    saveRequest(dir, 'Other/Elsewhere', { method: 'GET', url: `${echoBase}/other`, headers: [] });

    const { status, json } = await call('POST', '/runner/run', { collection: 'Shop', environment: 'Local' });
    expect(status).toBe(200);
    const run = json as unknown as RunnerRunReport;
    expect(run.results.map((result) => [result.path, result.passed])).toEqual([
      ['Shop/1 List', true],
      ['Shop/2 Missing', false],
      ['Shop/3 Nested/a Create', true],
      ['Shop/4 Broken', false],
      ['Shop/10 Echo', false],
    ]);
    expect(run).toMatchObject({ collection: 'Shop', environment: 'Local', total: 5, passed: 2, failed: 3 });
    expect(run.results[1]).toMatchObject({ status: 404, error: 'Answered 404 Not Found.' });
    expect(run.results[2]).toMatchObject({ method: 'POST', status: 201 });
    expect(run.results[3]?.error).toMatch(/^Could not be read: /);
    expect(run.results[4]).toMatchObject({ url: `${echoBase}/echo`, error: 'No value for {{token}}.' });
    expect(seen).toEqual([]); // the request with a missing variable was not sent, and Other was not run

    const withToken = await call('POST', '/runner/run', { collection: 'Shop', variables: { baseUrl: echoBase, token: 'abc' } });
    expect(withToken.json).toMatchObject({ passed: 4, failed: 1 }); // everything now goes to the echo server; only the broken file fails
    expect(seen.find((entry) => entry.url === '/echo')?.auth).toBe('Bearer abc');

    const failedOnly = await call('POST', '/runner/run', { collection: 'Shop', environment: 'Local', only: ['Shop/2 Missing', 'Shop/4 Broken'] });
    expect((failedOnly.json as unknown as RunnerRunReport).results.map((result) => result.path)).toEqual(['Shop/2 Missing', 'Shop/4 Broken']);
    expect(failedOnly.json).toMatchObject({ total: 2, passed: 0, failed: 2 });

    const junit = await call('POST', '/runner/junit', { report: run });
    expect(junit.status).toBe(200);
    expect(junit.json.xml).toBe(junitReport(run));
    expect((await call('POST', '/runner/junit', { report: { collection: 'Shop' } })).status).toBe(400);

    const folder = await call('POST', '/runner/run', { collection: 'Shop/3 Nested', environment: 'Local' });
    expect(folder.json).toMatchObject({ collection: 'Shop/3 Nested', total: 1, passed: 1 });
    expect((await call('GET', '/runner/history')).json).toEqual([]); // a run adds nothing to the history
  });

  it('skips live requests in a run without sending them, and counts them apart', async () => {
    const { call, dir } = await admin();
    saveRequest(dir, 'Live/1 List', { method: 'GET', url: `${echoBase}/list`, headers: [] });
    saveRequest(dir, 'Live/2 Socket', { method: 'WS', url: `${echoBase.replace('http', 'ws')}/socket`, headers: [] });
    saveRequest(dir, 'Live/3 Feed', { method: 'SSE', url: `${echoBase}/feed`, headers: [] });
    const { status, json } = await call('POST', '/runner/run', { collection: 'Live' });
    expect(status).toBe(200);
    const run = json as unknown as RunnerRunReport;
    expect(run).toMatchObject({ total: 3, passed: 1, failed: 0, skipped: 2 });
    expect(run.results[1]).toEqual({ path: 'Live/2 Socket', name: '2 Socket', method: 'WS', url: `${echoBase.replace('http', 'ws')}/socket`, passed: false, skipped: true, error: 'A WebSocket stays open, so a run does not send it. Open it on its own.' });
    expect(run.results[2]).toMatchObject({ skipped: true, error: 'An event stream stays open, so a run does not send it. Open it on its own.' });
    expect(seen.map((entry) => entry.url)).toEqual(['/list']); // neither live request was sent
    const plain = await call('POST', '/runner/run', { collection: 'Live', only: ['Live/1 List'] });
    expect(plain.json).not.toHaveProperty('skipped'); // a run with no live requests has no skipped count
  });

  it('answers 404 for a collection that is not there and 400 for an unknown environment', async () => {
    const { call, dir } = await admin();
    saveRequest(dir, 'Shop/1 List', { method: 'GET', url: '{{baseUrl}}/todos', headers: [] });
    expect((await call('POST', '/runner/run', { collection: 'Nope' })).status).toBe(404);
    const unknown = await call('POST', '/runner/run', { collection: 'Shop', environment: 'Staging' });
    expect(unknown.status).toBe(400);
    expect(unknown.json.detail).toBe('No environment "Staging".');
    expect((await call('POST', '/runner/run', { collection: 'Shop', stop: true })).status).toBe(400);
  });

  it('on a team server, runs against this backend in process', async () => {
    const { call, dir } = await admin({ mounted: { prefix: '/b/todo' } });
    saveRequest(dir, 'Shop/1 List', { method: 'GET', url: '{{baseUrl}}/todos', headers: [] });
    saveRequest(dir, 'Shop/2 Outside', { method: 'GET', url: `${echoBase}/outside`, headers: [] });
    const { json } = await call('POST', '/runner/run', { collection: 'Shop', environment: 'Local' });
    expect((json as unknown as RunnerRunReport).results.map((result) => [result.name, result.passed, result.status])).toEqual([
      ['1 List', true, 200],
      ['2 Outside', false, undefined],
    ]);
    expect(seen).toEqual([]);
  });
});

describe('collection run: the CLI', () => {
  it('runs a collection with an environment and --var, writes JUnit, and exits 1 when one fails', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'backend.json'), JSON.stringify({ name: 'ci', port: 4556 }));
    mkdirSync(join(dir, 'environments'));
    writeFileSync(join(dir, 'environments', 'CI.json'), JSON.stringify({ variables: [{ name: 'api', value: echoBase }, { name: 'token', secret: true }] }));
    saveRequest(dir, 'Smoke/1 Ping', { method: 'GET', url: '{{api}}/ping', headers: [{ name: 'authorization', value: 'Bearer {{token}}' }] });
    saveRequest(dir, 'Smoke/2 Second', { method: 'GET', url: '{{api}}/two', headers: [], settings: { timeoutMs: 2000 } });
    const junit = join(dir, 'out', 'junit.xml');
    mkdirSync(dirname(junit));

    const ok = await cli(['run', dir, 'Smoke', '--env', 'CI', '--var', 'token=abc', '--junit', junit]);
    expect(ok.stderr).toBe('');
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain('Smoke with CI');
    expect(ok.stdout).toContain('2 passed, 0 failed, 2 in');
    expect(seen).toEqual([
      { url: '/ping', auth: 'Bearer abc' },
      { url: '/two', auth: undefined },
    ]);
    expect(readFileSync(junit, 'utf8')).toContain('<testsuite name="Smoke (CI)" tests="2" failures="0"');

    saveRequest(dir, 'Smoke/3 Fails', { method: 'GET', url: '{{api}}/fail', headers: [] });
    const bad = await cli(['run', dir, 'Smoke', '--env', 'CI', '--var', 'token=abc', '--base-url', echoBase, '--json']);
    expect(bad.status).toBe(1);
    expect(JSON.parse(bad.stdout)).toMatchObject({ total: 3, passed: 2, failed: 1, results: [{}, {}, { name: '3 Fails', status: 500 }] });

    // With no --env, Local is used: its baseUrl is where serve answers, or --base-url.
    saveRequest(dir, 'Mock/1 Todos', { method: 'GET', url: '{{baseUrl}}/todos', headers: [] });
    const local = await cli(['run', dir, 'Mock', '--base-url', `${echoBase}/base`]);
    expect(local.stdout).toContain('Mock with Local');
    expect(local.status).toBe(0);
    expect(seen.at(-1)).toEqual({ url: '/base/todos', auth: undefined });

    const missing = await cli(['run', dir, 'Nope']);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('No collection or folder "Nope".');
    expect((await cli(['run', dir])).stderr).toContain('run needs a collection');
  });
});
