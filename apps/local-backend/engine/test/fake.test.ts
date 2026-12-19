import { afterEach, describe, expect, it } from 'vitest';

import { Fake, FAKE_HELPERS } from '../src/fake.ts';
import { Rng } from '../src/import/generate.ts';
import { fill, type PlaceholderContext } from '../src/placeholders.ts';
import type { BackendInput } from '../src/schema.ts';

import { json, serve, stopAll } from './helpers.ts';

afterEach(stopAll);

const NOW = new Date('2026-06-01T12:00:00.000Z');
const make = (seed: string): Fake => new Fake(seed, { now: () => NOW });

describe('AC-M21: the fake data generator', () => {
  it('AC-M21: a fixed seed gives the same output, another seed another one', () => {
    const run = (seed: string): unknown[] => {
      const fake = make(seed);
      return FAKE_HELPERS.map((name) => fake.helper(name));
    };
    expect(run('seed-1')).toEqual(run('seed-1'));
    expect(run('seed-1')).not.toEqual(run('seed-2'));
  });

  it('AC-M21: makes names (English and Arabic), emails, phones, addresses, images, lorem, dates, uuids, booleans and numbers', () => {
    const fake = make('shapes');
    expect(fake.name()).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(fake.nameAr()).toMatch(/^[؀-ۿ]+ [؀-ۿ]+$/);
    expect(fake.email()).toMatch(/^[a-z]+\.[a-z]+\d{1,2}@example\.(com|org|net)$/);
    expect(fake.phone()).toMatch(/^\+\d{10,15}$/);
    expect(fake.street()).toMatch(/^\d+ [A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(fake.address()).toContain(', ');
    expect(fake.image(200, 100)).toMatch(/^\/__placeholder\/200x100\.svg\?c=[0-9a-f]{6}$/);
    expect(fake.sentence()).toMatch(/^[A-Z][a-z ]+\.$/);
    expect(fake.words(4).split(' ')).toHaveLength(4);
    expect(fake.paragraph().split('. ').length).toBeGreaterThanOrEqual(3);
    expect(Date.parse(fake.pastDate())).toBeLessThan(NOW.getTime());
    expect(Date.parse(fake.futureDate())).toBeGreaterThan(NOW.getTime());
    expect(fake.uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(typeof fake.boolean()).toBe('boolean');
    for (let i = 0; i < 50; i += 1) expect(fake.number(5, 9)).toBeGreaterThanOrEqual(5);
    expect(fake.number(9, 5)).toBeLessThanOrEqual(9);
  });

  it('AC-M21: puts the engine origin in front of image addresses, never an outside host', () => {
    const fake = new Fake('img', { origin: 'http://192.168.1.4:8443', prefix: '/b/x' });
    expect(fake.avatar()).toMatch(/^http:\/\/192\.168\.1\.4:8443\/b\/x\/__placeholder\/128x128\.svg/);
  });

  it('AC-M21: {{fake.*}} works in responses for every helper, with arguments, and an unknown helper is null', () => {
    const context = (seed: string): PlaceholderContext => ({ now: () => NOW, uuid: () => 'u', seq: () => 1, rng: new Rng(seed) });
    for (const name of FAKE_HELPERS) expect(fill(`{{fake.${name}}}`, context('p')), name).not.toBeNull();
    expect(fill('{{fake.number 5 5}}', context('p'))).toBe(5);
    expect(fill('{{fake.words 3}}', context('p'))).toMatch(/^\w+ \w+ \w+$/);
    expect(fill('{{fake.boolean}}', context('p'))).toEqual(expect.any(Boolean));
    expect(fill('{{fake.nonsense}}', context('p'))).toBeNull();
    expect(fill({ a: '{{fake.name}}' }, context('same'))).toEqual(fill({ a: '{{fake.name}}' }, context('same')));
  });
});

const people: BackendInput = {
  name: 'people',
  collections: [
    { name: 'team', fields: [{ name: 'label', type: 'string' }] },
    {
      name: 'people',
      fields: [
        { name: 'fullName', type: 'string', required: true },
        { name: 'email', type: 'string', required: true, unique: true },
        { name: 'phone', type: 'string' },
        { name: 'city', type: 'string' },
        { name: 'avatar', type: 'string' },
        { name: 'bio', type: 'string' },
        { name: 'age', type: 'number' },
        { name: 'active', type: 'boolean' },
        { name: 'joinedAt', type: 'date' },
        { name: 'role', type: 'enum', enumValues: ['admin', 'member'] },
        { name: 'team', type: 'relation', relationTo: 'team' },
      ],
    },
  ],
};

async function generate(seed: string, count = 5): Promise<{ status: number; body: Record<string, unknown>; rows: Record<string, unknown>[] }> {
  const { backend } = await serve(people);
  const admin = `http://127.0.0.1:${backend.admin.port}/__admin`;
  const headers = { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' };
  await fetch(`${admin}/data/team`, { method: 'POST', headers, body: JSON.stringify({ label: 'Core' }) });
  const response = await fetch(`${admin}/content/tables/people/generate`, { method: 'POST', headers, body: JSON.stringify({ count, seed }) });
  const body = await json(response);
  const page = await json(await fetch(`${admin}/data/people?limit=100`, { headers }));
  return { status: response.status, body, rows: page.rows as Record<string, unknown>[] };
}

describe('AC-M21: Generate N rows', () => {
  it('AC-M21: fills rows by field type and name, and a fixed seed gives the same rows', async () => {
    const first = await generate('fixed', 6);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ created: 6, seed: 'fixed' });
    expect(first.rows).toHaveLength(6);
    const [row] = first.rows;
    expect(row?.email).toMatch(/@example\.(com|org|net)$/);
    expect(row?.phone).toMatch(/^\+\d+$/);
    expect(row?.avatar).toContain('/__placeholder/');
    expect(typeof row?.age).toBe('number');
    expect(typeof row?.active).toBe('boolean');
    expect(['admin', 'member']).toContain(row?.role);
    expect(row?.team).toBe(1);
    expect(new Set(first.rows.map((item) => item.email)).size).toBe(6);
    const again = await generate('fixed', 6);
    const strip = (rows: Record<string, unknown>[]): unknown[] => rows.map(({ id: _id, ...rest }) => rest);
    expect(strip(again.rows)).toEqual(strip(first.rows));
    expect(strip((await generate('other', 6)).rows)).not.toEqual(strip(first.rows));
  });

  it('AC-M21: refuses a missing table and a wrong count', async () => {
    const { backend } = await serve(people);
    const admin = `http://127.0.0.1:${backend.admin.port}/__admin`;
    const headers = { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' };
    const post = (table: string, body: unknown): Promise<Response> => fetch(`${admin}/content/tables/${table}/generate`, { method: 'POST', headers, body: JSON.stringify(body) });
    expect((await post('nope', { count: 3 })).status).toBe(404);
    expect((await post('people', { count: 0 })).status).toBe(400);
    expect((await post('people', { count: 1001 })).status).toBe(400);
    expect((await post('people', { count: 2, seed: 'bad seed!' })).status).toBe(400);
  });

  it('AC-M21: serves the placeholder picture that image addresses point at', async () => {
    const { url } = await serve(people);
    const response = await fetch(`${url}/__placeholder/320x200.svg?c=336699`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/svg+xml');
    expect(await response.text()).toContain('width="320"');
  });
});
