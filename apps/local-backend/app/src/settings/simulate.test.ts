import { describe, expect, it } from 'vitest';

import type { Definition } from '../api/types';

import { changesOf, definitionFrom, formFrom, problemsOf } from './draft';
import { simulatedFrom, simulationOf, simulationOff } from './simulate';

const definition: Definition = {
  name: 'shop',
  auth: { accessTtlMin: 30, mode: 'cookie' },
  network: { preset: '3g-slow' },
  latency: { default: { minMs: 100, maxMs: 900 } },
  testMode: true,
  cors: { origins: '*' },
  faults: { failureRate: 0.05, failureStatus: 503, failureBody: { error: 'down' }, dropRate: 0.02, rateLimit: { requests: 10, perSeconds: 60, key: 'user' }, slowDownload: 64 },
  endpoints: [],
};

describe('Simulate in the Settings draft (T17.D4, S3)', () => {
  it('AC-D4-11: reads the simulation and writes it back unchanged, keeping the keys it has no control for', () => {
    const form = formFrom(definition);
    expect(form.simulate).toMatchObject({ network: { preset: '3g-slow' }, offline: false, latency: { mode: 'range', min: '100', max: '900' }, failRate: '5', failStatus: '503', dropRate: '2', limit: { on: true, requests: '10', key: 'user' }, testMode: true, session: 'cookie' });
    expect(changesOf(form, form, false)).toEqual([]);
    expect(definitionFrom(definition, form, false)).toMatchObject({ network: definition.network, latency: definition.latency, testMode: true, faults: definition.faults, auth: { mode: 'cookie' }, cors: definition.cors });
  });

  it('AC-D4-11: names each simulation change and writes it in the same definition', () => {
    const base = formFrom(definition);
    const form = { ...base, simulate: { ...base.simulate, offline: true, failRate: '0', limit: { ...base.simulate.limit, on: false }, testMode: false, session: 'bearer' as const } };
    expect(changesOf(base, form, false)).toEqual(['network', 'server errors', 'rate limit', 'test mode', 'session mode']);
    const saved = definitionFrom(definition, form, false);
    expect(saved.faults).toEqual({ failureBody: { error: 'down' }, dropRate: 0.02, offline: true, slowDownload: 64 });
    expect('testMode' in saved).toBe(false);
    expect(saved.auth).toEqual({ accessTtlMin: 30, refreshTtlDays: 30 });
  });

  it('AC-D4-11: turning simulation off clears every simulation but keeps test mode and the session mode', () => {
    const base = formFrom(definition);
    const off = { ...base, simulate: simulationOff(base.simulate) };
    expect(changesOf(base, off, false)).toEqual(['network', 'delay', 'server errors', 'dropped connections', 'rate limit', 'slow transfers']);
    const saved = definitionFrom(definition, off, false);
    expect(saved.faults).toEqual({ failureBody: { error: 'down' } });
    expect('network' in saved || 'latency' in saved).toBe(false);
    expect(saved).toMatchObject({ testMode: true, auth: { mode: 'cookie' } });
    expect(simulationOf(simulatedFrom(off.simulate))).toEqual([]);
  });

  it('AC-D4-11: refuses values the engine would refuse', () => {
    const base = formFrom(definition);
    const bad = { ...base, simulate: { ...base.simulate, failRate: '120', failStatus: '200', dropRate: 'x', latency: { ...base.simulate.latency, min: '900', max: '100' }, limit: { ...base.simulate.limit, requests: '0' } } };
    expect(problemsOf(bad)).toEqual({
      failRate: 'A percentage from 0 to 100.',
      failStatus: 'A status from 400 to 599.',
      dropRate: 'A percentage from 0 to 100.',
      delay: 'The shortest delay cannot be longer than the longest.',
      limit: 'Requests from 1 to 1000000, in 1 to 86400 seconds.',
    });
  });

  it('AC-D4-12: says what is simulated in short words, and nothing when nothing is', () => {
    expect(simulationOf(definition)).toEqual(['Slow 3G', '100 to 900 ms delay', '5% errors (503)', '2% dropped connections', 'rate limit 10 per 60 s', 'slow transfers']);
    expect(simulationOf({ faults: { offline: true, failureRate: 0.05 }, network: { preset: 'instant' } })).toEqual(['Offline', '5% server errors (500)']);
    expect(simulationOf({ network: { preset: 'instant' }, testMode: true, faults: { failureBody: {} } })).toEqual([]);
  });
});
