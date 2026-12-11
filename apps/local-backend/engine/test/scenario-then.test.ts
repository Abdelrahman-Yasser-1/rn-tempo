import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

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
  name: 'stateful',
  endpoints: [
    {
      id: 'login',
      type: 'static',
      method: 'POST',
      path: '/login',
      body: { token: 'abc' },
      scenarios: {
        // Login fails twice, then succeeds.
        flaky: { status: 500, then: { after: 2 } },
        // A first attempt is locked until the request says it waited, then a captcha, then the normal answer.
        locked: { status: 423, body: { locked: true }, then: { scenario: 'captcha', when: [{ part: 'header', name: 'x-waited', test: 'present' }] } },
        captcha: { status: 401, body: { captcha: true }, then: { after: 1 } },
        vip: { status: 202, body: { vip: true }, when: [{ part: 'query', name: 'vip', test: 'present' }], then: { scenario: 'serverError', after: 1 } },
      },
    },
  ],
};

async function login(url: string, query = '', headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${url}/login${query}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });
}

async function statuses(url: string, count: number, query = '', headers: Record<string, string> = {}): Promise<number[]> {
  const out: number[] = [];
  for (let index = 0; index < count; index += 1) out.push((await login(url, query, headers)).status);
  return out;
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

const withThen = (then: unknown, scenarios: Record<string, unknown> = {}): unknown => ({
  name: 't',
  endpoints: [{ id: 'e', type: 'static', method: 'GET', path: '/e', scenarios: { s: { status: 500, then }, ...scenarios } }],
});

describe('stateful scenarios (T17.H6)', () => {
  it('AC-1: after N requests, a forced scenario hands over to the normal response, and stays there', async () => {
    const { url, backend } = await serve(definition);
    backend.engine.setScenario('login', 'flaky');
    expect(await statuses(url, 4)).toEqual([500, 500, 200, 200]);
    expect(backend.engine.requests.snapshot().map((entry) => [entry.scenario, entry.matchedBy])).toEqual([
      ['flaky', 'forced'],
      ['flaky', 'forced'],
      [undefined, 'then'],
      [undefined, 'then'],
    ]);
  });

  it('AC-2: then.when hands over after the matching request, which still gets the old scenario, and hand-overs chain', async () => {
    const { url, backend } = await serve(definition);
    backend.engine.setScenario('login', 'locked');
    expect(await statuses(url, 2)).toEqual([423, 423]);
    expect((await login(url, '', { 'x-waited': '1' })).status).toBe(423);
    const captcha = await login(url);
    expect(captcha.status).toBe(401);
    expect(await json(captcha)).toMatchObject({ captcha: true });
    expect(await statuses(url, 2)).toEqual([200, 200]);
    expect(backend.engine.requests.snapshot().map((entry) => entry.matchedBy)).toEqual(['forced', 'forced', 'forced', 'then', 'then', 'then']);
  });

  it('AC-3: a scenario picked by its when conditions hands over too, here to a built-in', async () => {
    const { url } = await serve(definition);
    expect(await statuses(url, 1)).toEqual([200]);
    expect(await statuses(url, 3, '?vip=1')).toEqual([202, 500, 500]);
    // The hand-over wins over when matches and applies to every request now.
    expect(await statuses(url, 1)).toEqual([500]);
  });

  it('AC-4: the header still wins over a hand-over and does not count towards after', async () => {
    const { url, backend } = await serve(definition);
    backend.engine.setScenario('login', 'flaky');
    expect((await login(url)).status).toBe(500);
    expect((await login(url, '', { 'x-tempo-scenario': 'captcha' })).status).toBe(401);
    expect(await statuses(url, 2)).toEqual([500, 200]);
    expect((await login(url, '', { 'x-tempo-scenario': 'notFound' })).status).toBe(404);
    expect((await login(url)).status).toBe(200);
  });

  it('AC-5: forcing or clearing a scenario, and a changed definition, start the hand-over again', async () => {
    const { url, backend } = await serve(definition);
    backend.engine.setScenario('login', 'flaky');
    expect(await statuses(url, 3)).toEqual([500, 500, 200]);
    backend.engine.setScenario('login', 'flaky');
    expect(await statuses(url, 3)).toEqual([500, 500, 200]);
    backend.engine.clearScenario('login');
    await statuses(url, 2, '?vip=1');
    expect(await statuses(url, 1)).toEqual([500]);
    backend.engine.clearScenario();
    expect(await statuses(url, 1)).toEqual([200]);
    await statuses(url, 2, '?vip=1');
    await backend.engine.applyDefinition(parseBackend(definition));
    expect(await statuses(url, 1)).toEqual([200]);
  });

  it('AC-6: requests sent together still hand over after exactly N', async () => {
    const { url, backend } = await serve(definition);
    backend.engine.setScenario('login', 'flaky');
    const together = await Promise.all([login(url), login(url), login(url), login(url)]);
    expect(together.map((response) => response.status).sort()).toEqual([200, 200, 500, 500]);
  });

  it('AC-7: the test kit hands over the same way, and a new session starts again', async () => {
    const dir = tempDir();
    dirs.push(dir);
    writeFileSync(join(dir, 'backend.json'), JSON.stringify(definition));
    const kit = setupTempoBackend({ source: dir, hooks: false });
    kits.push(kit);
    await kit.start();
    kit.scenario('login', 'flaky');
    expect(await statuses(kit.url, 3)).toEqual([500, 500, 200]);
    expect(kit.requests().map((entry) => entry.matchedBy)).toEqual(['forced', 'forced', 'then']);
    kit.reset();
    kit.scenario('login', 'flaky');
    expect(await statuses(kit.url, 1)).toEqual([500]);
  });

  it('AC-8: a definition without then still loads and responds the same', async () => {
    const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'jest-project', 'backend', 'backend.json'), 'utf8')) as BackendInput;
    expect(() => parseBackend(fixture)).not.toThrow();
    const { url, backend } = await serve({ name: 'old', endpoints: [{ id: 'cfg', type: 'static', method: 'GET', path: '/cfg', scenarios: { down: { status: 503 } } }] });
    backend.engine.setScenario('cfg', 'down');
    const codes: number[] = [];
    for (let index = 0; index < 3; index += 1) codes.push((await fetch(`${url}/cfg`)).status);
    expect(codes).toEqual([503, 503, 503]);
  });
});

describe('then in backend.json', () => {
  it('AC-9: needs exactly one of after or when', () => {
    expect(issuesOf(withThen({ after: 2 }))).toEqual([]);
    expect(issuesOf(withThen({ when: [{ part: 'query', name: 'q', test: 'present' }] }))).toEqual([]);
    expect(issuesOf(withThen({}))).toEqual(['endpoints[0].scenarios.s.then: A hand-over needs exactly one of "after" or "when".']);
    expect(issuesOf(withThen({ after: 1, when: [{ part: 'query', name: 'q', test: 'present' }] }))).toHaveLength(1);
  });

  it('AC-10: after is a whole number from 1, when is not empty, and unknown keys are refused', () => {
    expect(issuesOf(withThen({ after: 0 }))).toHaveLength(1);
    expect(issuesOf(withThen({ after: 1.5 }))).toHaveLength(1);
    expect(issuesOf(withThen({ when: [] }))).toHaveLength(1);
    expect(issuesOf(withThen({ after: 1, next: 'x' }))).toHaveLength(1);
  });

  it('AC-11: then.scenario names a scenario of the endpoint or a built-in', () => {
    expect(issuesOf(withThen({ after: 1, scenario: 'other' }, { other: { status: 418 } }))).toEqual([]);
    expect(issuesOf(withThen({ after: 1, scenario: 'serverError' }))).toEqual([]);
    expect(issuesOf(withThen({ after: 1, scenario: 's' }))).toEqual([]);
    expect(issuesOf(withThen({ after: 1, scenario: 'nope' }))).toEqual(['endpoints[0].scenarios.s.then.scenario: There is no scenario named "nope" on this endpoint or among the built-ins.']);
  });
});
