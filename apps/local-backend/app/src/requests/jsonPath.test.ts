import { describe, expect, it } from 'vitest';

import { MAX_MATCHES, queryJsonPath } from './jsonPath';

const store = {
  name: 'Corner shop',
  items: [
    { id: 1, name: 'Tea', price: 4, tags: ['hot'] },
    { id: 2, name: 'Cake', price: 12, tags: [] },
    { id: 3, name: 'Juice', price: 6, stock: 0 },
  ],
  'first name': 'Ada',
};

const matches = (path: string, root: unknown = store) => {
  const result = queryJsonPath(root, path);
  if ('error' in result) throw new Error(result.error);
  return result.matches;
};

describe('JSONPath filter', () => {
  it('reads keys, indexes and quoted keys, with or without the leading $', () => {
    expect(matches('$')).toEqual([store]);
    expect(matches('$.name')).toEqual(['Corner shop']);
    expect(matches('items[0].name')).toEqual(['Tea']);
    expect(matches('$.items[-1].id')).toEqual([3]);
    expect(matches(`$['first name']`)).toEqual(['Ada']);
    expect(matches('$["first name"]')).toEqual(['Ada']);
    expect(matches('$.items.length')).toEqual([3]);
    expect(matches('$.nope')).toEqual([]);
    expect(matches('$.items[9]')).toEqual([]);
  });

  it('reads wildcards, every level below, slices and lists', () => {
    expect(matches('$.items[*].id')).toEqual([1, 2, 3]);
    expect(matches('$.items.*.name')).toEqual(['Tea', 'Cake', 'Juice']);
    expect(matches('$..name')).toEqual(['Corner shop', 'Tea', 'Cake', 'Juice']);
    expect(matches('$..tags[0]')).toEqual(['hot']);
    expect(matches('$.items[1:].id')).toEqual([2, 3]);
    expect(matches('$.items[:-1].id')).toEqual([1, 2]);
    expect(matches('$.items[::2].id')).toEqual([1, 3]);
    expect(matches('$.items[::-1].id')).toEqual([3, 2, 1]);
    expect(matches('$.items[0,2].name')).toEqual(['Tea', 'Juice']);
    expect(matches(`$.items[0]['id','price']`)).toEqual([1, 4]);
  });

  it('filters items by a test on each one', () => {
    expect(matches('$.items[?(@.price < 10)].name')).toEqual(['Tea', 'Juice']);
    expect(matches('$.items[?(@.price >= 12)].id')).toEqual([2]);
    expect(matches(`$.items[?(@.name == 'Cake')].price`)).toEqual([12]);
    expect(matches('$.items[?(@.stock)].name')).toEqual(['Juice']);
    expect(matches('$.items[?(@.price > 5 && @.price < 10)].name')).toEqual(['Juice']);
    expect(matches('$.items[?(@.id == 1 || @.id == 3)].id')).toEqual([1, 3]);
    expect(matches('$.items[?(@.tags.length > 0)].name')).toEqual(['Tea']);
    expect(matches('$.items[?(@.name != "Tea")].id')).toEqual([2, 3]);
    expect(matches('$.items[?(@.price < "x")].id')).toEqual([]);
  });

  it('says why a path cannot be read', () => {
    expect(queryJsonPath(store, '')).toEqual({ error: 'Not a path we can read: it is empty.' });
    expect(queryJsonPath(store, '$.items[0')).toEqual({
      error: 'Not a path we can read: a [ is not closed.',
    });
    expect(queryJsonPath(store, '$.items[?(price < 3)]')).toEqual({
      error: 'Not a path we can read: a filter reads the item as @, as in @.price.',
    });
    expect('error' in queryJsonPath(store, '$.items[1:2:0]')).toBe(true);
    expect('error' in queryJsonPath(store, '$.items[?(@.name == Tea)]')).toBe(true);
  });

  it('never reads inherited keys and stops at the most matches it keeps', () => {
    expect(matches('$.constructor')).toEqual([]);
    expect(
      matches(
        '$..*',
        Array.from({ length: MAX_MATCHES + 50 }, (_, index) => index),
      ),
    ).toHaveLength(MAX_MATCHES);
  });
});
