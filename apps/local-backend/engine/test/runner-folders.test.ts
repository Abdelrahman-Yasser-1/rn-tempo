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
