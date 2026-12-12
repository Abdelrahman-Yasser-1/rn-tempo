import { describe, expect, it } from 'vitest';

import { childPath, matchesOf, previewKind, treeLines } from './jsonTree';

describe('response tree', () => {
  it('writes paths the way checks read them', () => {
    expect(childPath('$', 'order')).toBe('order');
    expect(childPath('order', 'items')).toBe('order.items');
    expect(childPath('order.items', 0)).toBe('order.items[0]');
    expect(childPath('$', 0)).toBe('[0]');
    expect(childPath('user', 'first name')).toBe('user["first name"]');
    expect(childPath('$', 'a"b')).toBe('$["a\\"b"]');
  });

  it('lists a line per value with its type, and skips folded branches', () => {
    const body = { order: { id: 'ord_1', items: [{ qty: 1 }] }, ok: true };
    expect(treeLines(body, new Set()).map((line) => [line.path, line.kind, line.value])).toEqual([
      ['$', 'object', ''],
      ['order', 'object', ''],
      ['order.id', 'string', '"ord_1"'],
      ['order.items', 'array', ''],
      ['order.items[0]', 'object', ''],
      ['order.items[0].qty', 'number', '1'],
      ['ok', 'boolean', 'true'],
    ]);
    expect(treeLines(body, new Set(['order'])).map((line) => line.path)).toEqual([
      '$',
      'order',
      'ok',
    ]);
  });

  it('finds every match in any case', () => {
    expect(matchesOf('orderId order ORDER', 'order')).toEqual([0, 8, 14]);
    expect(matchesOf('abc', '')).toEqual([]);
  });

  it('previews HTML and images only', () => {
    expect(previewKind('text/html', 'utf8')).toBe('html');
    expect(previewKind('image/png', 'base64')).toBe('image');
    expect(previewKind('image/svg+xml', 'utf8')).toBe('svg');
    expect(previewKind('application/json', 'utf8')).toBeNull();
  });
});
