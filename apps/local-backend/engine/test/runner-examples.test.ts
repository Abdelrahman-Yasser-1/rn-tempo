import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { RunnerFiles } from '../src/runner/files.ts';
import { SecretStore } from '../src/secrets.ts';

function files(): { files: RunnerFiles; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'runner-examples-'));
  mkdirSync(join(dir, '.data'));
  return { dir, files: new RunnerFiles({ dir, dataDir: join(dir, '.data'), secrets: new SecretStore(join(dir, '.data')), baseUrl: () => '' }) };
}

const request = { request: { method: 'GET', url: '{{baseUrl}}/orders/1', headers: [] } };
const response = { name: '200 OK', status: 200, statusText: 'OK', headers: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Set-Cookie', value: 'sid=s1' }, { name: 'X-Api-Key', value: 'k' }], body: '{"id":1}' };
const now = new Date('2026-12-13T10:00:00Z');

describe('examples on a saved request', () => {
  it('keeps a response, leaving out headers that carry a session or a key', () => {
    const { files: runner, dir } = files();
    runner.writeRequest('Shop/Get order', request);
    const { saved, leftOut } = runner.saveExample('Shop/Get order', response, now);
    expect(leftOut).toEqual(['Set-Cookie', 'X-Api-Key']);
    expect(saved.examples).toEqual([{ name: '200 OK', status: 200, statusText: 'OK', headers: [{ name: 'Content-Type', value: 'application/json' }], body: '{"id":1}', savedAt: '2026-12-13T10:00:00.000Z' }]);
    const file = readFileSync(join(dir, 'requests', 'Shop', 'Get order.json'), 'utf8');
    expect(file).toContain('"examples"');
    expect(file).not.toContain('sid=s1');
    expect(runner.readRequest('Shop/Get order').examples).toHaveLength(1);
  });

  it('replaces one of the same name in its place, keeps them when the request is saved, and removes one', () => {
    const { files: runner } = files();
    runner.writeRequest('Shop/Get order', request);
    runner.saveExample('Shop/Get order', response, now);
    runner.saveExample('Shop/Get order', { name: '404', status: 404, body: 'Not found' }, now);
    runner.saveExample('Shop/Get order', { ...response, body: '{"id":2}' }, now);
    expect(runner.readRequest('Shop/Get order').examples?.map((example) => [example.name, example.body])).toEqual([
      ['200 OK', '{"id":2}'],
      ['404', 'Not found'],
    ]);
    runner.writeRequest('Shop/Get order', { ...request, description: 'Reads one order.' });
    expect(runner.readRequest('Shop/Get order').examples).toHaveLength(2);
    expect(runner.deleteExample('Shop/Get order', '404').examples?.map((example) => example.name)).toEqual(['200 OK']);
    expect(runner.deleteExample('Shop/Get order', '200 OK').examples).toBeUndefined();
  });

  it('says what is wrong with an example', () => {
    const { files: runner } = files();
    runner.writeRequest('Shop/Get order', request);
    expect(() => runner.saveExample('Shop/Get order', { name: '', status: 200, body: '' })).toThrow(/has a name/);
    expect(() => runner.saveExample('Shop/Get order', { name: 'Big', status: 200, body: 'x'.repeat(300 * 1024) })).toThrow(/256 KB/);
    expect(() => runner.saveExample('Shop/Get order', { name: 'x', status: 200, body: '', extra: 1 })).toThrow(/"extra" is not part/);
    expect(() => runner.saveExample('Shop/Nope', response)).toThrow(/No saved request/);
    expect(() => runner.deleteExample('Shop/Get order', 'missing')).toThrow(/No example "missing"/);
    for (let index = 0; index < 10; index += 1) runner.saveExample('Shop/Get order', { name: `E${String(index)}`, status: 200, body: '' });
    expect(() => runner.saveExample('Shop/Get order', { name: 'E10', status: 200, body: '' })).toThrow(/at most 10 examples/);
  });
});
