import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { RunnerFileNotFound, RunnerFiles } from '../src/runner/files.ts';
import { SecretStore } from '../src/secrets.ts';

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
