import { afterEach, describe, expect, it } from 'vitest';

import type { BackendInput } from '../src/schema.ts';

import { json, serve, stopAll } from './helpers.ts';

afterEach(stopAll);

const route = (rotation?: 'matching' | 'sequential' | 'random'): BackendInput => ({
  name: 'rot',
  endpoints: [
    {
      id: 'get.job',
      type: 'static',
      method: 'GET',
      path: '/job',
      body: { state: 'normal' },
      ...(rotation === undefined ? {} : { rotation }),
      scenarios: {
        pending: { body: { state: 'pending' } },
        running: { body: { state: 'running' } },
        done: { body: { state: 'done' } },
      },
    },
  ],
});

async function states(url: string, count: number, headers: Record<string, string> = {}): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) out.push(String((await json(await fetch(`${url}/job`, { headers }))).state));
  return out;
}

const admin = (backend: { admin: { port: number; token: string } }, path: string, method = 'GET'): Promise<Response> =>
  fetch(`http://127.0.0.1:${backend.admin.port}/__admin${path}`, { method, headers: { authorization: `Bearer ${backend.admin.token}` } });

describe('AC-M20: scenario rotation', () => {
  it('AC-M20: matching (and a missing field) answers as it always did', async () => {
    for (const rotation of [undefined, 'matching' as const]) {
      const { url } = await serve(route(rotation));
      expect(await states(url, 3)).toEqual(['normal', 'normal', 'normal']);
      await stopAll();
    }
  });

  it('AC-M20: sequential cycles through the scenarios in order and starts again after the last', async () => {
    const { url } = await serve(route('sequential'));
    expect(await states(url, 7)).toEqual(['pending', 'running', 'done', 'pending', 'running', 'done', 'pending']);
  });

  it('AC-M20: sequential starts again on a restart (the position is in memory)', async () => {
    const first = await serve(route('sequential'));
    expect(await states(first.url, 2)).toEqual(['pending', 'running']);
    await stopAll();
    const second = await serve(route('sequential'));
    expect(await states(second.url, 1)).toEqual(['pending']);
  });

  it('AC-M20: reset starts the sequence again from the first scenario, and an unknown route is a 404', async () => {
    const { url, backend } = await serve(route('sequential'));
    expect(await states(url, 2)).toEqual(['pending', 'running']);
    const reset = await admin(backend, `/endpoints/${encodeURIComponent('get.job')}/rotation/reset`, 'POST');
    expect(reset.status).toBe(200);
    expect(await json(reset)).toEqual({ ok: true, endpointId: 'get.job' });
    expect(await states(url, 2)).toEqual(['pending', 'running']);
    expect((await admin(backend, '/endpoints/nope/rotation/reset', 'POST')).status).toBe(404);
  });

  it('AC-M20: random picks only the endpoint\'s own scenarios, and a seed makes the picks repeat', async () => {
    const run = async (seed: string): Promise<string[]> => {
      const { url } = await serve(route('random'), { seed });
      const picks = await states(url, 24);
      await stopAll();
      return picks;
    };
    const a = await run('seed-a');
    expect(await run('seed-a')).toEqual(a);
    expect(new Set(a).size).toBeGreaterThan(1);
    for (const pick of a) expect(['pending', 'running', 'done']).toContain(pick);
    expect((await run('seed-b')).join()).not.toBe(a.join());
  });

  it('AC-M20: random without a seed still answers with one of the scenarios', async () => {
    const { url } = await serve(route('random'));
    for (const pick of await states(url, 10)) expect(['pending', 'running', 'done']).toContain(pick);
  });

  it('AC-M20: the scenario header and a forced scenario win over the rotation, and do not move it', async () => {
    const { url, backend } = await serve(route('sequential'));
    expect(await states(url, 1)).toEqual(['pending']);
    expect(await states(url, 2, { 'x-tempo-scenario': 'done' })).toEqual(['done', 'done']);
    expect(await states(url, 1)).toEqual(['running']);
    const forced = await fetch(`http://127.0.0.1:${backend.admin.port}/__admin/scenarios/${encodeURIComponent('get.job')}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'done' }),
    });
    expect(forced.status).toBe(200);
    expect(await states(url, 2)).toEqual(['done', 'done']);
  });

  it('AC-M20: a route without scenarios ignores the rotation, and a wrong mode is refused', async () => {
    const plain: BackendInput = { name: 'p', endpoints: [{ id: 'get.a', type: 'static', method: 'GET', path: '/job', body: { state: 'normal' }, rotation: 'sequential', scenarios: {} }] };
    const { url } = await serve(plain);
    expect(await states(url, 2)).toEqual(['normal', 'normal']);
    await expect(serve({ ...plain, endpoints: [{ ...plain.endpoints![0]!, rotation: 'shuffle' as never }] })).rejects.toThrow();
  });

  it('AC-M20: the request log names the scenario the rotation picked', async () => {
    const { url, backend } = await serve(route('sequential'));
    await states(url, 1);
    const log = await json(await admin(backend, '/requests'));
    expect(JSON.stringify(log)).toContain('"scenario":"pending"');
    expect(JSON.stringify(log)).toContain('"matchedBy":"rotation"');
  });
});
