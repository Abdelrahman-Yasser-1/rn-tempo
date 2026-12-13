import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { runCollection } from '../src/runner/collection.ts';
import { RunnerFileNotFound, RunnerFiles } from '../src/runner/files.ts';
import { SecretStore } from '../src/secrets.ts';
import type { RunnerResponse } from '../src/shared/admin-api.ts';

const listTodos = { request: { method: 'GET', url: '{{baseUrl}}/todos', headers: [] } };

function files(): { files: RunnerFiles; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'runner-folders-'));
  const dataDir = join(dir, '.data');
  return { dir, files: new RunnerFiles({ dir, dataDir, secrets: new SecretStore(dataDir), baseUrl: () => 'http://127.0.0.1:3000' }) };
}

describe('duplicating saved requests and folders', () => {
  it('copies a request beside itself as Name copy, then Name copy 2', () => {
    const { files: runner, dir } = files();
    runner.writeRequest('Todos/List', listTodos);
    expect(runner.duplicate({ from: 'Todos/List' })).toEqual({ path: 'Todos/List copy', kind: 'request' });
    expect(runner.duplicate({ from: 'Todos/List' })).toEqual({ path: 'Todos/List copy 2', kind: 'request' });
    expect(readFileSync(join(dir, 'requests/Todos/List copy.json'), 'utf8')).toBe(readFileSync(join(dir, 'requests/Todos/List.json'), 'utf8'));
    expect(runner.tree().collections[0]?.requests.map((request) => request.name)).toEqual(['List', 'List copy', 'List copy 2']);
  });

  it('copies a folder with its requests and folders, and leaves links out', () => {
    const { files: runner, dir } = files();
    runner.writeRequest('Todos/Auth/Sign in', listTodos);
    runner.writeRequest('Todos/Auth/Deep/Refresh', listTodos);
    writeFileSync(join(dir, 'outside.json'), '{}');
    symlinkSync(join(dir, 'outside.json'), join(dir, 'requests/Todos/Auth/Linked.json'));
    expect(runner.duplicate({ from: 'Todos/Auth' })).toEqual({ path: 'Todos/Auth copy', kind: 'folder' });
    expect(runner.readRequest('Todos/Auth copy/Sign in').request.url).toBe('{{baseUrl}}/todos');
    expect(runner.readRequest('Todos/Auth copy/Deep/Refresh').name).toBe('Refresh');
    expect(existsSync(join(dir, 'requests/Todos/Auth copy/Linked.json'))).toBe(false);
    expect(runner.duplicate({ from: 'Todos' })).toEqual({ path: 'Todos copy', kind: 'folder' });
  });

  it('refuses what is not there or not named', () => {
    const { files: runner } = files();
    expect(() => runner.duplicate({ from: 'Nope/Missing' })).toThrow(RunnerFileNotFound);
    expect(() => runner.duplicate({})).toThrow('Send { "from": "Collection/Name" }.');
    expect(() => runner.duplicate({ from: '../etc' })).toThrow();
  });
});

describe('ordering what a folder holds', () => {
  const names = (runner: RunnerFiles, index = 0) => {
    const collection = runner.tree().collections[index];
    return { folders: collection?.folders.map((folder) => folder.name), requests: collection?.requests.map((request) => request.name) };
  };

  it('lists the names in .folder.json first, then the rest by name', () => {
    const { files: runner, dir } = files();
    for (const name of ['Alpha', 'Beta', 'Gamma', 'Delta']) runner.writeRequest(`Shop/${name}`, listTodos);
    runner.createFolder('Shop/Cart');
    runner.createFolder('Shop/Auth');
    expect(runner.setOrder({ folder: 'Shop', order: ['Gamma', 'Missing', 'Alpha', 'Cart', 'Gamma'] })).toEqual({ folder: 'Shop', order: ['Gamma', 'Alpha', 'Cart'] });
    expect(names(runner)).toEqual({ folders: ['Cart', 'Auth'], requests: ['Gamma', 'Alpha', 'Beta', 'Delta'] });
    expect(JSON.parse(readFileSync(join(dir, 'requests/Shop/.folder.json'), 'utf8'))).toEqual({ order: ['Gamma', 'Alpha', 'Cart'] });
    runner.setOrder({ folder: 'Shop', order: [] });
    expect(existsSync(join(dir, 'requests/Shop/.folder.json'))).toBe(false);
    expect(names(runner).requests).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma']);
  });

  it('orders the collections, and keeps other settings in the file', () => {
    const { files: runner, dir } = files();
    runner.createFolder('Admin');
    runner.createFolder('Shop');
    runner.setOrder({ folder: '', order: ['Shop'] });
    expect(runner.tree().collections.map((collection) => collection.name)).toEqual(['Shop', 'Admin']);
    writeFileSync(join(dir, 'requests/Shop/.folder.json'), JSON.stringify({ variables: [{ name: 'cartId', value: 'crt_77' }] }));
    runner.writeRequest('Shop/B', listTodos);
    runner.writeRequest('Shop/A', listTodos);
    runner.setOrder({ folder: 'Shop', order: ['B', 'A'] });
    expect(JSON.parse(readFileSync(join(dir, 'requests/Shop/.folder.json'), 'utf8'))).toEqual({ variables: [{ name: 'cartId', value: 'crt_77' }], order: ['B', 'A'] });
  });

  it('keeps a renamed entry in place, drops one that moves away and puts a copy after its original', () => {
    const { files: runner } = files();
    for (const name of ['A', 'B', 'C']) runner.writeRequest(`Shop/${name}`, listTodos);
    runner.createFolder('Admin');
    runner.setOrder({ folder: 'Shop', order: ['C', 'B', 'A'] });
    runner.move({ from: 'Shop/B', to: 'Shop/Bee' });
    expect(names(runner, 1).requests).toEqual(['C', 'Bee', 'A']);
    runner.duplicate({ from: 'Shop/C' });
    expect(names(runner, 1).requests).toEqual(['C', 'C copy', 'Bee', 'A']);
    runner.move({ from: 'Shop/C', to: 'Admin/C' });
    expect(runner.setOrder({ folder: 'Shop', order: ['C copy', 'Bee', 'A'] }).order).toEqual(['C copy', 'Bee', 'A']);
    runner.duplicate({ from: 'Shop' });
    expect(names(runner, 2).requests).toEqual(['C copy', 'Bee', 'A']);
  });

  it('refuses a bad order or a missing folder', () => {
    const { files: runner } = files();
    expect(() => runner.setOrder({ folder: 'Shop', order: 'A' })).toThrow('Send { "folder"');
    expect(() => runner.setOrder({ folder: 'Shop', order: [] })).toThrow(RunnerFileNotFound);
    expect(() => runner.setOrder({ folder: '../x', order: [] })).toThrow();
  });
});

describe('folder variables and auth', () => {
  it('keeps variables and auth in .folder.json beside the order, and refuses bad ones', () => {
    const { files: runner, dir } = files();
    runner.writeRequest('Shop/B', listTodos);
    runner.writeRequest('Shop/A', listTodos);
    runner.setOrder({ folder: 'Shop', order: ['B', 'A'] });
    const saved = runner.writeFolderSettings({ path: 'Shop', variables: [{ name: 'cartId', value: 'crt_77' }], auth: { kind: 'bearer', token: '{{token}}' } });
    expect(saved).toEqual({ path: 'Shop', variables: [{ name: 'cartId', value: 'crt_77' }], auth: { kind: 'bearer', token: '{{token}}' } });
    expect(JSON.parse(readFileSync(join(dir, 'requests/Shop/.folder.json'), 'utf8'))).toEqual({ order: ['B', 'A'], variables: [{ name: 'cartId', value: 'crt_77' }], auth: { kind: 'bearer', token: '{{token}}' } });
    expect(runner.folderSettings('Shop')).toEqual(saved);
    expect(runner.writeFolderSettings({ path: 'Shop', variables: [] })).toEqual({ path: 'Shop', variables: [] });
    expect(JSON.parse(readFileSync(join(dir, 'requests/Shop/.folder.json'), 'utf8'))).toEqual({ order: ['B', 'A'] });
    expect(() => runner.writeFolderSettings({ path: 'Shop', variables: [{ name: 'bad name', value: '' }] })).toThrow('not a variable name');
    expect(() => runner.writeFolderSettings({ path: 'Shop', variables: [{ name: 'a', value: '' }, { name: 'a', value: '' }] })).toThrow('listed twice');
    expect(() => runner.writeFolderSettings({ path: 'Shop', variables: [], auth: { kind: 'oauth' } })).toThrow('"auth" is');
    expect(() => runner.writeFolderSettings({ path: 'Nope', variables: [] })).toThrow(RunnerFileNotFound);
    expect(() => runner.writeFolderSettings({ path: 'Shop', extra: 1 })).toThrow('"extra" is not part');
  });

  it('merges variables inner over outer and takes the nearest auth', () => {
    const { files: runner, dir } = files();
    runner.writeRequest('Shop/Cart/Add', listTodos);
    runner.writeFolderSettings({ path: 'Shop', variables: [{ name: 'currency', value: 'EGP' }, { name: 'cartId', value: 'outer' }], auth: { kind: 'basic', username: 'u', password: 'p' } });
    runner.writeFolderSettings({ path: 'Shop/Cart', variables: [{ name: 'cartId', value: 'crt_77' }], auth: { kind: 'apikey', name: 'X-Key', place: 'header', value: '{{key}}' } });
    expect(runner.inherited('Shop/Cart/Add', 'request')).toEqual({
      variables: { currency: 'EGP', cartId: 'crt_77' },
      auth: { kind: 'apikey', name: 'X-Key', place: 'header', value: '{{key}}' },
      authFrom: 'Shop/Cart',
    });
    expect(runner.inherited('Shop', 'folder')).toEqual({ variables: { currency: 'EGP', cartId: 'outer' }, auth: { kind: 'basic', username: 'u', password: 'p' }, authFrom: 'Shop' });
    writeFileSync(join(dir, 'requests/Shop/Cart/.folder.json'), '{ not json');
    expect(runner.inherited('Shop/Cart/Add', 'request').authFrom).toBe('Shop');
  });

  it('keeps folder headers and merges them inner over outer, names without case', () => {
    const { files: runner, dir } = files();
    runner.writeRequest('Shop/Cart/Add', listTodos);
    const saved = runner.writeFolderSettings({ path: 'Shop', variables: [], headers: [{ name: 'Accept', value: 'application/json' }, { name: 'X-Tenant', value: 'outer' }] });
    expect(saved).toEqual({ path: 'Shop', variables: [], headers: [{ name: 'Accept', value: 'application/json' }, { name: 'X-Tenant', value: 'outer' }] });
    expect(JSON.parse(readFileSync(join(dir, 'requests/Shop/.folder.json'), 'utf8'))).toEqual({ headers: saved.headers });
    runner.writeFolderSettings({ path: 'Shop/Cart', variables: [], headers: [{ name: 'x-tenant', value: '{{tenant}}' }] });
    expect(runner.inherited('Shop/Cart/Add', 'request')).toEqual({
      variables: {},
      headers: [
        { name: 'Accept', value: 'application/json', from: 'Shop' },
        { name: 'x-tenant', value: '{{tenant}}', from: 'Shop/Cart' },
      ],
    });
    expect(() => runner.writeFolderSettings({ path: 'Shop', variables: [], headers: [{ name: 'A', value: '' }, { name: 'a', value: '' }] })).toThrow('listed twice');
    expect(() => runner.writeFolderSettings({ path: 'Shop', variables: [], headers: [{ name: 'bad name', value: '' }] })).toThrow('"headers" is');
    expect(runner.writeFolderSettings({ path: 'Shop', variables: [], headers: [] })).toEqual({ path: 'Shop', variables: [] });
  });
});

describe('a collection run with folder settings', () => {
  it('sends each request with its folders variables and auth', async () => {
    const { files: runner } = files();
    runner.writeRequest('Shop/Cart/Add', { request: { method: 'POST', url: 'https://api.test/carts/{{cartId}}', headers: [] } });
    runner.writeRequest('Shop/List', { request: { method: 'GET', url: 'https://api.test/{{currency}}', headers: [{ name: 'Authorization', value: 'Bearer mine' }] } });
    runner.writeFolderSettings({ path: 'Shop', variables: [{ name: 'currency', value: 'EGP' }], auth: { kind: 'bearer', token: 'shop' } });
    runner.writeFolderSettings({ path: 'Shop/Cart', variables: [{ name: 'cartId', value: 'crt_77' }] });
    const sent: { url: string; auth: string | undefined }[] = [];
    const report = await runCollection(runner, { collection: 'Shop' }, (request) => {
      sent.push({ url: request.url, auth: request.headers.find((header) => header.name === 'Authorization')?.value });
      return Promise.resolve({ status: 200, statusText: 'OK', headers: [], body: '', size: 0, timing: { totalMs: 1 } } as unknown as RunnerResponse);
    });
    expect(report.passed).toBe(2);
    expect(sent).toEqual([
      { url: 'https://api.test/carts/crt_77', auth: 'Bearer shop' },
      { url: 'https://api.test/EGP', auth: 'Bearer mine' },
    ]);
  });
});
