import { describe, expect, it } from 'vitest';

import type { Definition } from '../api/types';

import { changesOf, checkOrigin, definitionFrom, formFrom, needsRestart, problemsOf } from './draft';

const definition: Definition = {
  name: 'shop',
  port: 8556,
  https: true,
  auth: { accessTtlMin: 30, refreshTtlDays: 30, mode: 'cookie' },
  media: { maxBytes: 104_857_600 },
  cors: { origins: ['http://localhost:5173'], methods: ['GET'], credentials: true, maxAge: 600 },
  faults: { failureRate: 0.1 },
  endpoints: [],
};

describe('the Settings draft (T17.D4)', () => {
  it('AC-D4-10: reads the saved values and writes them back unchanged, keeping every other key', () => {
    const form = formFrom(definition);
    expect(form).toMatchObject({ port: '8556', https: true, accessMin: '30', maxMb: '100', cors: { on: true, any: false, origins: ['http://localhost:5173'], credentials: true } });
    expect(changesOf(form, form, false)).toEqual([]);
    expect(definitionFrom(definition, form, false)).toEqual(definition);
  });

  it('AC-D4-10: names each change in the save bar order and says when the backend must restart', () => {
    const base = formFrom(definition);
    const form = { ...base, port: '8560', cors: { ...base.cors, origins: [...base.cors.origins, 'https://staging.acme.dev'] }, accessMin: '45' };
    expect(changesOf(base, form, false)).toEqual(['port', 'CORS origins', 'access token lifetime']);
    expect(needsRestart(base, form)).toBe(true);
    expect(needsRestart(base, { ...base, accessMin: '45' })).toBe(false);
    expect(definitionFrom(definition, form, false)).toMatchObject({ port: 8560, auth: { accessTtlMin: 45, mode: 'cookie' }, cors: { origins: ['http://localhost:5173', 'https://staging.acme.dev'], methods: ['GET'] } });
  });

  it('AC-D4-10: turning CORS off removes it, and public API access is written only on a team server', () => {
    const base = formFrom(definition);
    const off = definitionFrom(definition, { ...base, cors: { ...base.cors, on: false } }, false);
    expect('cors' in off).toBe(false);
    expect('publicAccess' in off).toBe(false);
    expect(definitionFrom(definition, { ...base, publicAccess: 'key' }, true)).toMatchObject({ publicAccess: 'key' });
  });

  it('AC-D4-10: refuses values the engine would refuse', () => {
    const base = formFrom(definition);
    expect(problemsOf(base)).toEqual({});
    expect(problemsOf({ ...base, port: '70000' }).port).toMatch(/1 to 65535/);
    expect(problemsOf({ ...base, cors: { ...base.cors, origins: ['localhost:3000'] } }).origins).toMatch(/is not an origin/);
    expect(problemsOf({ ...base, cors: { ...base.cors, any: true, credentials: true } }).origins).toMatch(/Cookies need a list/);
    expect(problemsOf({ ...base, cors: { ...base.cors, origins: [] } }).origins).toMatch(/at least one origin/);
  });

  it('AC-D4-5: checks an origin the way the engine matches it', () => {
    const cors = formFrom(definition).cors;
    expect(checkOrigin(cors, 'http://localhost:5173/')).toMatchObject({ pass: true });
    expect(checkOrigin(cors, 'http://localhost:3000')).toMatchObject({ pass: false, text: expect.stringContaining('not in the list') as unknown });
    expect(checkOrigin({ ...cors, on: false }, 'http://localhost:5173')).toMatchObject({ pass: false, text: expect.stringContaining('CORS is off') as unknown });
    expect(checkOrigin({ ...cors, any: true }, 'https://anything.dev')).toMatchObject({ pass: true });
    expect(checkOrigin(cors, 'not an address')).toMatchObject({ pass: false });
  });
});
