import { describe, expect, it } from 'vitest';

import type { RunnerRunReport, RunnerTree } from '../api/admin-api.gen';
import {
  countRequests,
  findFolder,
  folderPaths,
  lastResult,
  lastRunOf,
  movedPath,
  nameProblem,
  parentOf,
  reordered,
} from './folders';

const request = (path: string) => ({
  path,
  name: path.split('/').at(-1) ?? path,
  method: 'GET',
  url: '/x',
});
const tree: RunnerTree = {
  collections: [
    {
      path: 'Shop',
      name: 'Shop',
      folders: [
        { path: 'Shop/Cart', name: 'Cart', folders: [], requests: [request('Shop/Cart/Add')] },
      ],
      requests: [request('Shop/List')],
    },
    { path: 'Auth', name: 'Auth', folders: [], requests: [] },
  ],
  problems: [],
};
const report = (collection: string, paths: string[], startedAt: string): RunnerRunReport => ({
  collection,
  startedAt,
  totalMs: 10,
  total: paths.length,
  passed: paths.length,
  failed: 0,
  results: paths.map((path) => ({ path, name: path, passed: true, status: 200, totalMs: 5 })),
});

describe('folders', () => {
  it('finds folders, lists them and counts their requests', () => {
    expect(findFolder(tree, 'Shop/Cart')?.name).toBe('Cart');
    expect(findFolder(tree, 'Shop/Nope')).toBeUndefined();
    expect(folderPaths(tree)).toEqual(['Shop', 'Shop/Cart', 'Auth']);
    expect(
      countRequests(tree.collections[0] ?? { path: '', name: '', folders: [], requests: [] }),
    ).toBe(2);
    expect(parentOf('Shop/Cart/Add')).toBe('Shop/Cart');
    expect(parentOf('Shop')).toBe('');
  });

  it('moves paths under a folder and leaves others', () => {
    expect(movedPath('Shop/Cart/Add', 'Shop', 'Store')).toBe('Store/Cart/Add');
    expect(movedPath('Shop', 'Shop', 'Store')).toBe('Store');
    expect(movedPath('Shopping/List', 'Shop', 'Store')).toBe('Shopping/List');
  });

  it('checks a new name', () => {
    expect(nameProblem(' ', [])).toBe('Give it a name.');
    expect(nameProblem('a/b', [])).toMatch(/can’t hold/);
    expect(nameProblem('cart', ['Cart'])).toBe('cart is already here.');
    expect(nameProblem('Orders', ['Cart'])).toBeNull();
  });

  it('finds the newest result and run for a path', () => {
    const runs = [
      report('Shop/Cart', ['Shop/Cart/Add'], '2026-12-12T20:00:00Z'),
      report('Shop', ['Shop/List', 'Shop/Cart/Add'], '2026-12-12T19:00:00Z'),
    ];
    expect(lastResult(runs, 'Shop/List')?.status).toBe(200);
    expect(lastResult(runs, 'Auth/Login')).toBeUndefined();
    expect(lastRunOf(runs, 'Shop/Cart')?.collection).toBe('Shop/Cart');
    expect(lastRunOf(runs, 'Shop')?.collection).toBe('Shop');
    expect(lastRunOf(runs, 'Auth')).toBeUndefined();
  });
});

describe('reordered', () => {
  it('puts a name before or after another', () => {
    expect(reordered(['A', 'B', 'C'], 'C', 'A', false)).toEqual(['C', 'A', 'B']);
    expect(reordered(['A', 'B', 'C'], 'A', 'B', true)).toEqual(['B', 'A', 'C']);
    expect(reordered(['A', 'B', 'C'], 'A', 'C', true)).toEqual(['B', 'C', 'A']);
    expect(reordered(['A', 'B'], 'A', 'Missing', true)).toEqual(['A', 'B']);
  });
});
